import { emptyData } from '#lib/data/defaults';
import { normalizeAppData } from '#lib/data/validate';
import type { AppData } from '#lib/types';
import {
	createTrackerDoc,
	decodeTrackerDoc,
	encodeTrackerDoc,
	mergeTrackerDocs,
	trackerData,
	updateTrackerDoc,
	type TrackerDoc
} from './doc';
import type {
	AckResponse,
	DataResponse,
	DocWorkerRequest,
	DocWorkerResponse
} from './doc-worker-protocol';
import { loadLocalDoc, saveLocalDoc } from './local';

const CHANNEL_NAME = 'pkmn-tracker-crdt';
const PERSIST_DELAY = 150;

const scope = self as unknown as {
	onmessage: ((event: MessageEvent<DocWorkerRequest>) => void) | null;
	postMessage(message: DocWorkerResponse): void;
};

let doc: TrackerDoc | null = null;
let updatedAt = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let channel: BroadcastChannel | null = null;
let mergedSinceAck = false;

function reply(message: DataResponse): void {
	scope.postMessage(message);
}

/**
 * Fills in fields added by newer schema versions (for example `teams`) when a
 * document from an older version is loaded or merged, so every device ends up
 * with the complete shape and the extra fields get persisted.
 */
function normalizeDoc(current: TrackerDoc): TrackerDoc {
	return updateTrackerDoc(current, normalizeAppData(trackerData(current)));
}

function dataResponse(id: number | null, local: boolean): DataResponse {
	const snapshot = trackerData(doc!);
	return { type: 'data', id, data: snapshot, updatedAt, local };
}

function schedulePersist(): void {
	if (persistTimer) clearTimeout(persistTimer);
	persistTimer = setTimeout(() => {
		persistTimer = null;
		void persistNow();
	}, PERSIST_DELAY);
}

async function persistNow(): Promise<void> {
	if (!doc) return;
	try {
		await saveLocalDoc(encodeTrackerDoc(doc), updatedAt);
	} catch (error) {
		console.error('Could not persist the local CRDT document', error);
	}
}

function broadcast(): void {
	if (!doc || !channel) return;
	try {
		channel.postMessage(encodeTrackerDoc(doc));
	} catch (error) {
		console.error('Could not broadcast tracker changes', error);
	}
}

function setupChannel(): void {
	if (channel || typeof BroadcastChannel === 'undefined') return;
	channel = new BroadcastChannel(CHANNEL_NAME);
	channel.onmessage = (event) => {
		if (!doc) return;
		try {
			doc = normalizeDoc(mergeTrackerDocs(doc, decodeTrackerDoc(event.data as Uint8Array)));
			updatedAt = Date.now();
			mergedSinceAck = true;
			schedulePersist();
			reply(dataResponse(null, false));
		} catch (error) {
			console.error('Could not merge tracker changes from another tab', error);
		}
	};
}

async function handleInit(request: Extract<DocWorkerRequest, { type: 'init' }>): Promise<void> {
	setupChannel();
	const stored = await loadLocalDoc();
	const localData: AppData | null = request.data;

	if (stored && localData && request.updatedAt < stored.updatedAt) {
		doc = normalizeDoc(decodeTrackerDoc(stored.bytes));
		updatedAt = stored.updatedAt;
	} else if (localData) {
		doc = stored
			? updateTrackerDoc(decodeTrackerDoc(stored.bytes), localData)
			: createTrackerDoc(localData);
		updatedAt = Math.max(Date.now(), request.updatedAt);
		schedulePersist();
	} else {
		// No JSON cache means this browser was reset (or never had data), even
		// if an older CRDT document is still sitting in IndexedDB.
		doc = createTrackerDoc(emptyData());
		updatedAt = Date.now();
		schedulePersist();
	}

	doc = normalizeDoc(doc);
	schedulePersist();
	reply(dataResponse(request.id, false));
}

function handleUpdate(request: Extract<DocWorkerRequest, { type: 'update' }>): void {
	doc = updateTrackerDoc(doc!, request.data);
	updatedAt = request.updatedAt;
	schedulePersist();
	broadcast();
	// Normally the main thread already has this exact data, so only send a
	// snapshot back when a remote merge was folded into this update.
	const includeData = mergedSinceAck;
	mergedSinceAck = false;
	const ack: AckResponse = {
		type: 'ack',
		id: request.id,
		updatedAt,
		...(includeData ? { data: trackerData(doc) } : {})
	};
	scope.postMessage(ack);
}

function handleMerge(request: Extract<DocWorkerRequest, { type: 'merge' }>): void {
	doc = normalizeDoc(mergeTrackerDocs(doc!, decodeTrackerDoc(request.bytes)));
	mergedSinceAck = true;
	updatedAt = Date.now();
	schedulePersist();
	if (request.broadcast) broadcast();
	reply(dataResponse(request.id, false));
}

function handleReplace(request: Extract<DocWorkerRequest, { type: 'replace' }>): void {
	doc = normalizeDoc(decodeTrackerDoc(request.bytes));
	mergedSinceAck = true;
	updatedAt = Date.now();
	schedulePersist();
	if (request.broadcast) broadcast();
	reply(dataResponse(request.id, false));
}

function handleReset(request: Extract<DocWorkerRequest, { type: 'reset' }>): void {
	doc = createTrackerDoc(request.data);
	mergedSinceAck = true;
	updatedAt = request.updatedAt;
	schedulePersist();
	broadcast();
	reply(dataResponse(request.id, false));
}

scope.onmessage = (event) => {
	const request = event.data;
	try {
		switch (request.type) {
			case 'init':
				void handleInit(request).catch((error) => {
					scope.postMessage({
						type: 'error',
						id: request.id,
						message: error instanceof Error ? error.message : 'Could not load tracker data.'
					});
				});
				return;
			case 'update':
				handleUpdate(request);
				return;
			case 'merge':
				handleMerge(request);
				return;
			case 'replace':
				handleReplace(request);
				return;
			case 'reset':
				handleReset(request);
				return;
			case 'encode':
				if (doc) {
					scope.postMessage({
						type: 'encoded',
						id: request.id,
						bytes: encodeTrackerDoc(doc)
					});
				} else {
					scope.postMessage({ type: 'error', id: request.id, message: 'Tracker data is not ready.' });
				}
				return;
		}
	} catch (error) {
		scope.postMessage({
			type: 'error',
			id: request.id,
			message: error instanceof Error ? error.message : 'Tracker worker failed.'
		});
	}
};

// Tell the client that the message handler is installed and Automerge is ready.
scope.postMessage({ type: 'ready' });
