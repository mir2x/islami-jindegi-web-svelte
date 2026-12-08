import { PUBLIC_API_URL } from '$app/env/public';
import type { MediaItem, MediaType } from '#lib/types.ts';
import { auth } from '../auth.svelte.ts';
import { validateUpload } from './files.ts';

const CONCURRENCY = 3;

export interface UploadJob {
	id: string;
	name: string;
	size: number;
	progress: number;
	status: 'queued' | 'uploading' | 'done' | 'error';
	error?: string;
}

/** The API's error message from a failed response body (JSON `message`, or plain text). */
function errorMessage(status: number, body: string): string {
	try {
		const msg = JSON.parse(body)?.message;
		if (typeof msg === 'string' && msg) return msg;
	} catch {
		if (body && body.length < 300) return body;
	}
	return `Upload failed (${status})`;
}

async function apiPost<T>(path: string, body: unknown): Promise<T> {
	const token = auth.peekToken();
	const res = await fetch(`${PUBLIC_API_URL}${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
		body: JSON.stringify(body)
	});
	const text = await res.text();
	if (!res.ok) throw new Error(errorMessage(res.status, text));
	return JSON.parse(text) as T;
}

/** PUTs the file to storage with progress; XHR because fetch cannot report upload progress. */
function putFile(url: string, headers: Record<string, string>, file: File, onProgress: (pct: number) => void): Promise<void> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open('PUT', url);
		for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
		xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
		xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${xhr.status})`)));
		xhr.onerror = () => reject(new Error('Network error: check your connection'));
		xhr.ontimeout = () => reject(new Error('Upload timed out'));
		xhr.send(file);
	});
}

/**
 * Uploads one file straight to storage with a presigned URL, then registers it with the API. Going through the API's
 * own domain would pass Cloudflare, which refuses request bodies over 100 MB.
 */
async function uploadFile(file: File, onProgress: (pct: number) => void): Promise<MediaItem> {
	const target = await apiPost<{ key: string; uploadUrl: string; headers: Record<string, string> }>('/api/media/upload-url', {
		fileName: file.name,
		contentType: file.type,
		size: file.size
	});
	// Hold at 99% until the API has recorded the file.
	await putFile(target.uploadUrl, target.headers, file, (pct) => onProgress(Math.min(pct, 99)));
	return apiPost<MediaItem>('/api/media/upload-complete', { key: target.key, fileName: file.name });
}

/**
 * Uploads files a few at a time, however many are added and however often. Files the API would
 * reject are shown as failed jobs without being sent.
 */
export class UploadQueue {
	jobs = $state<UploadJob[]>([]);
	#pending: { id: string; file: File }[] = [];
	#running = 0;
	#batch: { uploaded: MediaItem[]; failed: number } = { uploaded: [], failed: 0 };

	constructor(
		private options: {
			/** Restricts uploads to one media type (e.g. a picker opened for audio). */
			accept?: MediaType;
			/** Runs once the queue drains, with the items uploaded since it last drained. */
			onIdle?: (uploaded: MediaItem[], failed: number) => void;
		} = {}
	) {}

	get active(): number {
		return this.jobs.filter((j) => j.status === 'queued' || j.status === 'uploading').length;
	}

	#patch(id: string, patch: Partial<UploadJob>) {
		const job = this.jobs.find((j) => j.id === id);
		if (job) Object.assign(job, patch);
	}

	enqueue = (files: File[]) => {
		for (const file of files) {
			const id = crypto.randomUUID();
			const error = validateUpload(file, this.options.accept);
			this.jobs.push({ id, name: file.name, size: file.size, progress: 0, status: error ? 'error' : 'queued', error: error ?? undefined });
			if (!error) this.#pending.push({ id, file });
		}
		this.#pump();
	};

	clear = () => {
		this.jobs = this.jobs.filter((j) => j.status === 'queued' || j.status === 'uploading');
	};

	#pump() {
		while (this.#running < CONCURRENCY && this.#pending.length > 0) {
			const { id, file } = this.#pending.shift()!;
			this.#running++;
			this.#patch(id, { status: 'uploading' });
			uploadFile(file, (progress) => this.#patch(id, { progress }))
				.then((item) => {
					this.#batch.uploaded.push(item);
					this.#patch(id, { status: 'done', progress: 100 });
				})
				.catch((err) => {
					this.#batch.failed++;
					this.#patch(id, { status: 'error', error: err instanceof Error ? err.message : 'Upload failed' });
				})
				.finally(() => {
					this.#running--;
					if (this.#running === 0 && this.#pending.length === 0) {
						const { uploaded, failed } = this.#batch;
						this.#batch = { uploaded: [], failed: 0 };
						this.options.onIdle?.(uploaded, failed);
					}
					this.#pump();
				});
		}
	}
}
