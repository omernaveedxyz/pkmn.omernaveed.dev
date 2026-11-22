import type { SyncConfig } from './types';

const DB_NAME = 'pkmn-tracker-sync';
const STORE_NAME = 'state';
const DB_VERSION = 1;

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
	if (databasePromise) return databasePromise;
	databasePromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const database = request.result;
			if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error('Could not open sync storage.'));
	});
	return databasePromise;
}

async function getValue<T>(key: string): Promise<T | null> {
	try {
		const database = await openDatabase();
		return await new Promise<T | null>((resolve) => {
			const transaction = database.transaction(STORE_NAME, 'readonly');
			const request = transaction.objectStore(STORE_NAME).get(key);
			request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
			request.onerror = () => resolve(null);
		});
	} catch {
		return null;
	}
}

async function setValue(key: string, value: unknown): Promise<void> {
	const database = await openDatabase();
	await new Promise<void>((resolve) => {
		const transaction = database.transaction(STORE_NAME, 'readwrite');
		transaction.objectStore(STORE_NAME).put(value, key);
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => resolve();
	});
}

async function deleteValue(key: string): Promise<void> {
	const database = await openDatabase();
	await new Promise<void>((resolve) => {
		const transaction = database.transaction(STORE_NAME, 'readwrite');
		transaction.objectStore(STORE_NAME).delete(key);
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => resolve();
	});
}

export interface LocalDocRecord {
	bytes: Uint8Array;
	updatedAt: number;
}

export function loadLocalDoc(): Promise<LocalDocRecord | null> {
	return getValue<LocalDocRecord>('doc');
}

export function saveLocalDoc(doc: Uint8Array, updatedAt: number): Promise<void> {
	return setValue('doc', { bytes: doc, updatedAt });
}

export function clearLocalDoc(): Promise<void> {
	return deleteValue('doc');
}

export function loadSyncConfig(): Promise<SyncConfig | null> {
	return getValue<SyncConfig>('config');
}

export function saveSyncConfig(config: SyncConfig): Promise<void> {
	// Config values can be Svelte state proxies, which IndexedDB cannot clone.
	return setValue('config', JSON.parse(JSON.stringify(config)) as SyncConfig);
}

export function clearSyncConfig(): Promise<void> {
	return deleteValue('config');
}
