import * as Automerge from '@automerge/automerge';
import type { AppData } from '#lib/types';

export type TrackerDoc = Automerge.Doc<AppData>;

/** Drops undefined keys so Automerge receives a plain JSON-compatible value. */
function toJsonValue<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isIdRecord(value: unknown): value is { id: string } {
	return isRecord(value) && typeof value.id === 'string';
}

function cloneValue<T>(value: T): T {
	return toJsonValue(value);
}

function reconcileObject(draft: Record<string, unknown>, target: Record<string, unknown>): void {
	for (const key of Object.keys(target)) {
		const next = target[key];
		if (next === undefined) {
			if (key in draft) delete draft[key];
			continue;
		}
		const current = draft[key];
		if (Array.isArray(next)) {
			if (!Array.isArray(current)) draft[key] = cloneValue(next);
			else reconcileArray(current, next);
		} else if (isRecord(next)) {
			if (!isRecord(current)) draft[key] = cloneValue(next);
			else reconcileObject(current, next);
		} else if (current !== next) {
			draft[key] = next;
		}
	}

	for (const key of Object.keys(draft)) {
		if (!(key in target) || target[key] === undefined) delete draft[key];
	}
}

function reconcileArray(draft: unknown[], target: unknown[]): void {
	const targetIsKeyed = target.every(isIdRecord);

	if (!targetIsKeyed) {
		if (JSON.stringify(draft) !== JSON.stringify(target)) {
			draft.splice(0, draft.length, ...cloneValue(target));
		}
		return;
	}

	const targetIds = new Set((target as Array<{ id: string }>).map((item) => item.id));

	// Remove deleted entities, keeping a lookup for the update pass. Scanning the
	// draft once per entity is quadratic once Automerge's proxy overhead is
	// included, which made large trackers take seconds per save.
	const draftById = new Map<string, unknown>();
	for (const item of draft) {
		if (isIdRecord(item) && targetIds.has(item.id)) draftById.set(item.id, item);
	}
	for (let index = draft.length - 1; index >= 0; index -= 1) {
		const item = draft[index];
		if (!isIdRecord(item) || !targetIds.has(item.id)) draft.splice(index, 1);
	}

	// Add new entities and update existing ones in place so concurrent field
	// edits keep merging.
	for (const targetItem of target as Array<Record<string, unknown> & { id: string }>) {
		const current = draftById.get(targetItem.id);
		if (current === undefined) {
			draft.push(cloneValue(targetItem));
		} else if (isRecord(current)) {
			reconcileObject(current, targetItem);
		}
	}

	let orderMatches = draft.length === target.length;
	if (orderMatches) {
		for (let index = 0; index < draft.length; index += 1) {
			const item = draft[index];
			if (!isIdRecord(item) || item.id !== (target[index] as { id: string }).id) {
				orderMatches = false;
				break;
			}
		}
	}
	if (!orderMatches) {
		// Automerge cannot insert an existing document object at a new position.
		// Recreate the list only when its order actually changed.
		draft.splice(0, draft.length, ...cloneValue(target));
	}
}

export function createTrackerDoc(data: AppData): TrackerDoc {
	return Automerge.from(
		toJsonValue(data) as unknown as Record<string, unknown>
	) as unknown as TrackerDoc;
}

export function trackerData(doc: TrackerDoc): AppData {
	return Automerge.toJS(doc) as AppData;
}

export function updateTrackerDoc(doc: TrackerDoc, data: AppData): TrackerDoc {
	// Callers pass plain data (a JSON snapshot or trackerData output), so the
	// extra stringify/parse clone here would only add latency to every save.
	return Automerge.change(doc, (draft) => {
		reconcileObject(
			draft as unknown as Record<string, unknown>,
			data as unknown as Record<string, unknown>
		);
	}) as unknown as TrackerDoc;
}

export function mergeTrackerDocs(local: TrackerDoc, remote: TrackerDoc): TrackerDoc {
	return Automerge.merge(local, remote) as unknown as TrackerDoc;
}

export function encodeTrackerDoc(doc: TrackerDoc): Uint8Array {
	return Automerge.save(doc);
}

export function decodeTrackerDoc(bytes: Uint8Array): TrackerDoc {
	return Automerge.load(bytes) as unknown as TrackerDoc;
}
