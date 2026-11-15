const DB_NAME = 'pkmn-tracker-media';
const STORE_NAME = 'images';
const DB_VERSION = 1;

let databasePromise: Promise<IDBDatabase> | null = null;

/**
 * Images that could not be written to IndexedDB stay here for the current
 * session. Safari private browsing refuses Blob writes (WebKit bug 198278), and
 * an in-memory copy at least keeps imports and uploads visible until reload.
 */
const volatileImages = new Map<string, Blob>();

export type ImageStorage = 'persistent' | 'volatile';

interface StoredImage {
	type: string;
	data: ArrayBuffer;
}

function openDatabase(): Promise<IDBDatabase> {
	if (databasePromise) return databasePromise;
	databasePromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const database = request.result;
			if (!database.objectStoreNames.contains(STORE_NAME)) {
				database.createObjectStore(STORE_NAME);
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () =>
			reject(request.error ?? new Error('Could not open the image store.'));
	});
	return databasePromise;
}

async function toStoredImage(blob: Blob): Promise<StoredImage> {
	return {
		type: blob.type || 'application/octet-stream',
		data: await blob.arrayBuffer()
	};
}

/** Reads both the current ArrayBuffer records and legacy Blob records. */
function fromStoredImage(value: unknown): Blob | null {
	if (value instanceof Blob) return value;
	if (value instanceof ArrayBuffer) {
		return new Blob([value], { type: 'application/octet-stream' });
	}
	if (value && typeof value === 'object') {
		const { type, data } = value as { type?: unknown; data?: unknown };
		const mimeType = typeof type === 'string' ? type : 'application/octet-stream';
		if (data instanceof ArrayBuffer) return new Blob([data], { type: mimeType });
		if (ArrayBuffer.isView(data)) {
			const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
			const copy = new Uint8Array(bytes.length);
			copy.set(bytes);
			return new Blob([copy], { type: mimeType });
		}
	}
	return null;
}

/**
 * Stores an image. Returns `volatile` when IndexedDB rejects the write (Safari
 * private browsing), in which case the image is kept in memory for the session.
 */
export async function saveImage(id: string, blob: Blob): Promise<ImageStorage> {
	const stored = await toStoredImage(blob);
	try {
		const database = await openDatabase();
		await new Promise<void>((resolve, reject) => {
			const transaction = database.transaction(STORE_NAME, 'readwrite');
			// ArrayBuffers survive Safari's private-browsing Blob restriction.
			transaction.objectStore(STORE_NAME).put(stored, id);
			transaction.oncomplete = () => resolve();
			transaction.onerror = () =>
				reject(transaction.error ?? new Error('Could not save the image.'));
		});
		volatileImages.delete(id);
		return 'persistent';
	} catch {
		volatileImages.set(id, blob);
		return 'volatile';
	}
}

export async function loadImage(id: string): Promise<Blob | null> {
	// A volatile copy is always the newest version: it is only kept when the
	// IndexedDB write failed.
	const volatile = volatileImages.get(id);
	if (volatile) return volatile;
	try {
		const database = await openDatabase();
		const value = await new Promise<unknown>((resolve) => {
			const transaction = database.transaction(STORE_NAME, 'readonly');
			const request = transaction.objectStore(STORE_NAME).get(id);
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve(null);
		});
		return fromStoredImage(value);
	} catch {
		return null;
	}
}

export async function deleteImages(ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	for (const id of ids) volatileImages.delete(id);
	try {
		const database = await openDatabase();
		await new Promise<void>((resolve) => {
			const transaction = database.transaction(STORE_NAME, 'readwrite');
			const store = transaction.objectStore(STORE_NAME);
			for (const id of ids) store.delete(id);
			transaction.oncomplete = () => resolve();
			transaction.onerror = () => resolve();
		});
	} catch {
		/* ignore missing database */
	}
}

export async function listImageIds(): Promise<string[]> {
	const ids = new Set(volatileImages.keys());
	try {
		const database = await openDatabase();
		const stored = await new Promise<IDBValidKey[]>((resolve) => {
			const transaction = database.transaction(STORE_NAME, 'readonly');
			const request = transaction.objectStore(STORE_NAME).getAllKeys();
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve([]);
		});
		for (const key of stored) {
			if (typeof key === 'string') ids.add(key);
		}
	} catch {
		/* ignore missing database */
	}
	return [...ids];
}

export async function clearImages(): Promise<void> {
	volatileImages.clear();
	try {
		const database = await openDatabase();
		await new Promise<void>((resolve) => {
			const transaction = database.transaction(STORE_NAME, 'readwrite');
			transaction.objectStore(STORE_NAME).clear();
			transaction.oncomplete = () => resolve();
			transaction.onerror = () => resolve();
		});
	} catch {
		/* ignore missing database */
	}
}

/** Number of images currently held only in memory for this session. */
export function volatileImageCount(): number {
	return volatileImages.size;
}

export interface CompressedImage {
	blob: Blob;
	mimeType: string;
	width: number;
	height: number;
}

/**
 * Resizes large photos and re-encodes them as WebP. Falls back to the original
 * file when the browser cannot decode it (e.g. HEIC on some platforms).
 */
export async function compressImage(
	file: File,
	maxDimension = 1280,
	quality = 0.78
): Promise<CompressedImage> {
	let bitmap: ImageBitmap | null = null;
	try {
		bitmap = await createImageBitmap(file);
		const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
		const width = Math.max(1, Math.round(bitmap.width * scale));
		const height = Math.max(1, Math.round(bitmap.height * scale));

		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas is unavailable.');
		context.drawImage(bitmap, 0, 0, width, height);

		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, 'image/webp', quality)
		);
		if (!blob) throw new Error('Could not encode the image.');
		return { blob, mimeType: 'image/webp', width, height };
	} catch {
		return {
			blob: file,
			mimeType: file.type || 'application/octet-stream',
			width: 0,
			height: 0
		};
	} finally {
		bitmap?.close();
	}
}

export async function blobToBase64(blob: Blob): Promise<string> {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	let binary = '';
	const chunkSize = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
	}
	return btoa(binary);
}

export function base64ToBlob(base64: string, mimeType = 'application/octet-stream'): Blob {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index);
	}
	return new Blob([bytes], { type: mimeType });
}
