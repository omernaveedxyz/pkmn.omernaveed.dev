import type { AppData } from '#lib/types';
import type {
	DocWorkerRequest,
	DocWorkerResponse,
	WorkerDataUpdate
} from './doc-worker-protocol';

type Pending = {
	kind: 'data' | 'bytes';
	resolve: (value: never) => void;
	reject: (error: Error) => void;
};

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

/**
 * Main-thread handle for the document worker. All Automerge reconciliation,
 * encoding and IndexedDB persistence happens off-thread; this class only moves
 * plain snapshots and encoded bytes across the boundary.
 */
export class DocWorkerClient {
	private worker: Worker | null = null;
	private nextId = 0;
	private pending = new Map<number, Pending>();
	private ready: Promise<void> | null = null;
	private markReady: (() => void) | null = null;
	private markFailed: ((error: Error) => void) | null = null;

	/** Called for every document update the worker reports, local or remote. */
	onData: ((update: WorkerDataUpdate) => void) | null = null;

	/** Called when the worker finishes a local update. */
	onAck: ((update: WorkerDataUpdate | null) => void) | null = null;

	private connect(): Worker {
		if (this.worker) return this.worker;
		const worker = new Worker(new URL('./doc-worker.ts', import.meta.url), { type: 'module' });
		// The worker loads Automerge's WASM before it can install its message
		// handler. Messages sent during that window would be dropped, so wait for
		// an explicit ready signal before requesting anything.
		this.ready = new Promise<void>((resolve, reject) => {
			const timeout = setTimeout(() => {
				const error = new Error('The tracker worker did not start.');
				this.markFailed?.(error);
				this.markFailed = null;
				this.markReady = null;
				for (const pending of this.pending.values()) pending.reject(error);
				this.pending.clear();
			}, 15000);
			this.markReady = () => {
				clearTimeout(timeout);
				resolve();
			};
			this.markFailed = (error) => {
				clearTimeout(timeout);
				reject(error);
			};
		});
		worker.onmessage = (event: MessageEvent<DocWorkerResponse>) => this.handleMessage(event.data);
		worker.onerror = (event) => {
			const error = new Error(event.message || 'The tracker worker failed.');
			this.markFailed?.(error);
			this.markFailed = null;
			this.markReady = null;
			for (const pending of this.pending.values()) pending.reject(error);
			this.pending.clear();
		};
		this.worker = worker;
		return worker;
	}

	private handleMessage(message: DocWorkerResponse): void {
		if (message.type === 'ready') {
			this.markReady?.();
			this.markReady = null;
			this.markFailed = null;
			return;
		}

		if (message.type === 'ack') {
			const pending = this.pending.get(message.id);
			if (pending?.kind === 'data') {
				this.pending.delete(message.id);
				pending.resolve(undefined as never);
			}
			this.onAck?.(
				message.data
					? { data: message.data, updatedAt: message.updatedAt, local: true }
					: null
			);
			return;
		}

		if (message.type === 'data') {
			const update: WorkerDataUpdate = {
				data: message.data,
				updatedAt: message.updatedAt,
				local: message.local
			};
			if (message.id !== null) {
				const pending = this.pending.get(message.id);
				if (pending?.kind === 'data') {
					this.pending.delete(message.id);
					pending.resolve(update as never);
				}
			}
			this.onData?.(update);
			return;
		}

		if (message.type === 'encoded') {
			const pending = this.pending.get(message.id);
			if (pending?.kind === 'bytes') {
				this.pending.delete(message.id);
				pending.resolve(message.bytes as never);
			}
			return;
		}

		const error = new Error(message.message);
		if (message.id !== null) {
			const pending = this.pending.get(message.id);
			if (pending) {
				this.pending.delete(message.id);
				pending.reject(error);
			}
		} else {
			console.error(error);
		}
	}

	private async request<T>(message: WithoutId<DocWorkerRequest>): Promise<T> {
		const worker = this.connect();
		await this.ready;
		const id = this.nextId + 1;
		this.nextId = id;
		return new Promise<T>((resolve, reject) => {
			this.pending.set(id, {
				kind: message.type === 'encode' ? 'bytes' : 'data',
				resolve: resolve as (value: never) => void,
				reject
			});
			worker.postMessage({ ...message, id } as DocWorkerRequest);
		});
	}

	init(data: AppData | null, updatedAt: number): Promise<WorkerDataUpdate> {
		return this.request({ type: 'init', data, updatedAt });
	}

	update(data: AppData, updatedAt: number): Promise<void> {
		return this.request({ type: 'update', data, updatedAt });
	}

	merge(bytes: Uint8Array, broadcast: boolean): Promise<WorkerDataUpdate> {
		return this.request({ type: 'merge', bytes, broadcast });
	}

	replace(bytes: Uint8Array, broadcast: boolean): Promise<WorkerDataUpdate> {
		return this.request({ type: 'replace', bytes, broadcast });
	}

	reset(data: AppData, updatedAt: number): Promise<WorkerDataUpdate> {
		return this.request({ type: 'reset', data, updatedAt });
	}

	encode(): Promise<Uint8Array> {
		return this.request({ type: 'encode' });
	}
}
