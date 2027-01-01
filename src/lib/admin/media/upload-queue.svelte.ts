import type { MediaItem, MediaType } from '#lib/types.ts';
import { validateUpload } from './files.ts';
import { uploadFile } from './upload-file.ts';

const CONCURRENCY = 3;

export interface UploadJob {
	id: string;
	name: string;
	size: number;
	/** Percent of bytes sent; 100 while still `uploading` means the server is storing the file. */
	progress: number;
	status: 'queued' | 'uploading' | 'done' | 'error';
	error?: string;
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
