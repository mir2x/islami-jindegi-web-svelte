import { PUBLIC_API_URL } from '$app/env/public';
import type { MediaItem } from '#lib/types.ts';
import { auth } from '../auth.svelte.ts';

/**
 * Files up to this size go through the API, whose Cloudflare edge is close to the admin. Cloudflare refuses bodies over
 * 100 MB, so larger files go straight to storage; the gap leaves room for the form-data around the file.
 */
const VIA_API_MAX_BYTES = 95 * 1024 * 1024;
/** Parts sent at once. Storage speaks HTTP/1.1, where browsers open at most 6 connections to a host. */
const PARALLEL_PARTS = 5;
const PART_ATTEMPTS = 4;

type OnProgress = (pct: number) => void;

class UploadError extends Error {
	constructor(
		message: string,
		/** HTTP status; 0 when no response arrived. */
		readonly status: number
	) {
		super(message);
	}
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

const authHeaders = (): Record<string, string> => {
	const token = auth.peekToken();
	return token ? { Authorization: `Bearer ${token}` } : {};
};

async function apiPost<T>(path: string, body: unknown): Promise<T> {
	const res = await fetch(`${PUBLIC_API_URL}${path}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...authHeaders() },
		body: JSON.stringify(body)
	});
	const text = await res.text();
	if (!res.ok) throw new Error(errorMessage(res.status, text));
	return JSON.parse(text) as T;
}

interface SendOptions {
	headers?: Record<string, string>;
	signal?: AbortSignal;
	onBytes: (loaded: number, total: number) => void;
}

/** Sends a body with progress; XHR because fetch cannot report upload progress. */
function send(method: 'POST' | 'PUT', url: string, body: Blob | FormData, { headers = {}, signal, onBytes }: SendOptions): Promise<string> {
	return new Promise((resolve, reject) => {
		const cancelled = () => reject(new UploadError('Upload cancelled', 0));
		if (signal?.aborted) return cancelled();
		const xhr = new XMLHttpRequest();
		const abort = () => xhr.abort();
		signal?.addEventListener('abort', abort, { once: true });
		xhr.open(method, url);
		for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
		xhr.upload.onprogress = (e) => e.lengthComputable && onBytes(e.loaded, e.total);
		xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.responseText) : reject(new UploadError(errorMessage(xhr.status, xhr.responseText), xhr.status)));
		xhr.onerror = () => reject(new UploadError('Network error: check your connection', 0));
		xhr.onabort = cancelled;
		xhr.onloadend = () => signal?.removeEventListener('abort', abort);
		xhr.send(body);
	});
}

async function uploadViaApi(file: File, onProgress: OnProgress): Promise<MediaItem> {
	const form = new FormData();
	form.append('file', file);
	const text = await send('POST', `${PUBLIC_API_URL}/api/media/upload`, form, {
		headers: authHeaders(),
		onBytes: (loaded, total) => onProgress(Math.round((loaded / total) * 100))
	});
	return JSON.parse(text) as MediaItem;
}

const isTemporary = (status: number) => status === 0 || status === 408 || status === 429 || status >= 500;

/** PUTs one part, sending it again after a dropped connection or a storage hiccup. */
async function sendPart(url: string, part: Blob, signal: AbortSignal, onLoaded: (bytes: number) => void): Promise<void> {
	for (let attempt = 1; ; attempt++) {
		try {
			await send('PUT', url, part, { signal, onBytes: onLoaded });
			onLoaded(part.size);
			return;
		} catch (err) {
			onLoaded(0);
			if (signal.aborted || attempt === PART_ATTEMPTS || !(err instanceof UploadError) || !isTemporary(err.status)) throw err;
			await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
		}
	}
}

async function uploadInParts(file: File, onProgress: OnProgress): Promise<MediaItem> {
	const { key, uploadId, partSize, urls } = await apiPost<{ key: string; uploadId: string; partSize: number; urls: string[] }>('/api/media/multipart/start', {
		fileName: file.name,
		contentType: file.type,
		size: file.size
	});
	const loaded = urls.map(() => 0);
	const stop = new AbortController();
	let next = 0;
	const worker = async () => {
		while (next < urls.length) {
			const i = next++;
			await sendPart(urls[i], file.slice(i * partSize, (i + 1) * partSize), stop.signal, (bytes) => {
				loaded[i] = bytes;
				onProgress(Math.floor((loaded.reduce((a, b) => a + b, 0) / file.size) * 100));
			});
		}
	};
	try {
		await Promise.all(Array.from({ length: PARALLEL_PARTS }, worker));
		return await apiPost<MediaItem>('/api/media/multipart/complete', { key, uploadId, fileName: file.name, size: file.size });
	} catch (err) {
		stop.abort();
		// Best effort: the API also drops unfinished uploads after a day.
		apiPost('/api/media/multipart/abort', { key, uploadId }).catch(() => {});
		throw err;
	}
}

/**
 * Uploads one file and returns its media library entry. Progress reaches 100 when every byte is sent; the promise
 * resolves a little later, once the file is stored and recorded.
 */
export const uploadFile = (file: File, onProgress: OnProgress): Promise<MediaItem> =>
	file.size <= VIA_API_MAX_BYTES ? uploadViaApi(file, onProgress) : uploadInParts(file, onProgress);
