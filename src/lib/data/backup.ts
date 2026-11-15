import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { AppData } from '../types';
import { base64ToBlob, compressImage, deleteImages, listImageIds, loadImage, saveImage } from './media';

const BACKUP_FORMAT = 'pkmn-tracker-backup';
const BACKUP_VERSION = 2;

export interface BackupMediaEntry {
	id: string;
	mimeType: string;
	blob: Blob;
}

/** media === undefined means a legacy JSON backup (images handled inside the JSON). */
export interface BackupContents {
	dataJson: string;
	media?: BackupMediaEntry[];
}

export interface OptimizeResult {
	changed: number;
	before: number;
	after: number;
	sizes: Record<string, number>;
}

export interface MediaRestoreResult {
	restored: number;
	expected: number;
	/** Images that could only be kept in memory (private browsing, no IDB). */
	volatile: number;
}

const EXTENSIONS: Record<string, string> = {
	'image/webp': 'webp',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/gif': 'gif',
	'image/svg+xml': 'svg'
};

function extensionFor(mimeType: string): string {
	return EXTENSIONS[mimeType.split(';')[0].trim().toLowerCase()] ?? 'bin';
}

export function mediaIds(data: AppData): string[] {
	return data.generations.flatMap((generation) =>
		generation.games.flatMap((game) => [
			...game.memories.map((memory) => memory.id),
			...(game.icon?.kind === 'media' ? [game.icon.value] : [])
		])
	);
}

/**
 * Full backup: a zip archive with data.json, manifest.json and binary image
 * files. Avoids base64 expansion so image-heavy backups stay much smaller.
 */
export async function buildBackupZip(
	data: AppData
): Promise<{ blob: Blob; mediaCount: number }> {
	const files: Zippable = {};
	files['data.json'] = [strToU8(JSON.stringify(data)), { level: 6 }];

	const manifestMedia: Array<{ id: string; mimeType: string; file: string }> = [];
	for (const id of mediaIds(data)) {
		const blob = await loadImage(id);
		if (!blob) continue;
		const mimeType = blob.type || 'application/octet-stream';
		const file = `media/${id}.${extensionFor(mimeType)}`;
		files[file] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
		manifestMedia.push({ id, mimeType, file });
	}

	files['manifest.json'] = [
		strToU8(
			JSON.stringify({
				format: BACKUP_FORMAT,
				version: BACKUP_VERSION,
				media: manifestMedia
			})
		),
		{ level: 6 }
	];

	const zipped = zipSync(files);
	return {
		blob: new Blob([zipped], { type: 'application/zip' }),
		mediaCount: manifestMedia.length
	};
}

/** Reads a full zip backup or a legacy JSON backup from a file. */
export async function readBackupFile(file: File): Promise<BackupContents> {
	const bytes = new Uint8Array(await file.arrayBuffer());

	// ZIP magic bytes
	if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
		const entries = unzipSync(bytes);
		const dataEntry = entries['data.json'];
		if (!dataEntry) throw new Error('Backup archive is missing its data file.');
		const dataJson = strFromU8(dataEntry);

		let manifest: unknown = null;
		const manifestEntry = entries['manifest.json'];
		if (manifestEntry) {
			try {
				manifest = JSON.parse(strFromU8(manifestEntry));
			} catch {
				manifest = null;
			}
		}

		const media: BackupMediaEntry[] = [];
		const mediaList =
			manifest && typeof manifest === 'object' && Array.isArray((manifest as { media?: unknown }).media)
				? (manifest as { media: unknown[] }).media
				: [];
		for (const item of mediaList) {
			if (!item || typeof item !== 'object') continue;
			const { id, mimeType, file } = item as Record<string, unknown>;
			if (typeof id !== 'string' || typeof file !== 'string') continue;
			const fileBytes = entries[file];
			if (!fileBytes) continue;
			const type = typeof mimeType === 'string' ? mimeType : 'application/octet-stream';
			media.push({ id, mimeType: type, blob: new Blob([fileBytes], { type }) });
		}

		// Fallback: if the manifest is missing (re-zipped backup), derive images
		// from the media/ folder names.
		if (media.length === 0) {
			for (const [name, fileBytes] of Object.entries(entries)) {
				if (!name.startsWith('media/') || !fileBytes) continue;
				const base = name.slice('media/'.length);
				const dot = base.lastIndexOf('.');
				const id = dot > 0 ? base.slice(0, dot) : base;
				const extension = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
				const type =
					extension === 'webp'
						? 'image/webp'
						: extension === 'png'
							? 'image/png'
							: extension === 'jpg' || extension === 'jpeg'
								? 'image/jpeg'
								: extension === 'gif'
									? 'image/gif'
									: 'application/octet-stream';
				media.push({ id, mimeType: type, blob: new Blob([fileBytes], { type }) });
			}
		}

		return { dataJson, media };
	}

	return { dataJson: new TextDecoder().decode(bytes), media: undefined };
}

/**
 * Restores extracted binary media into IndexedDB. Writes first, then prunes
 * images that the imported data no longer references, so a failed write cannot
 * wipe the existing library.
 */
export async function applyBackupMedia(
	entries: BackupMediaEntry[],
	data: AppData
): Promise<MediaRestoreResult> {
	const validIds = new Set(mediaIds(data));
	const validEntries = entries.filter((entry) => validIds.has(entry.id));

	let restored = 0;
	let volatile = 0;
	for (const entry of validEntries) {
		const storage = await saveImage(entry.id, entry.blob);
		if (storage === 'volatile') volatile += 1;
		restored += 1;
	}

	const existing = await listImageIds();
	const orphans = existing.filter((id) => !validIds.has(id));
	if (orphans.length > 0) await deleteImages(orphans);

	return { restored, expected: validEntries.length, volatile };
}

/**
 * Restores images from a legacy JSON backup. Returns null when the backup
 * predates image support (no `media` field), in which case images are kept.
 */
export async function importBackupMedia(
	raw: string,
	data: AppData
): Promise<MediaRestoreResult | null> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== 'object') return null;
	const media = (parsed as { media?: unknown }).media;
	if (!Array.isArray(media)) return null;

	const entries: BackupMediaEntry[] = [];
	for (const item of media) {
		if (!item || typeof item !== 'object') continue;
		const { id, mimeType, data: payload } = item as Record<string, unknown>;
		if (typeof id !== 'string' || typeof payload !== 'string') continue;
		const type = typeof mimeType === 'string' ? mimeType : 'application/octet-stream';
		entries.push({ id, mimeType: type, blob: base64ToBlob(payload, type) });
	}
	return applyBackupMedia(entries, data);
}

/**
 * Re-encodes every stored image at a smaller size/quality, keeping the original
 * bytes when compression would not make the file smaller.
 */
export async function optimizeMedia(
	data: AppData,
	maxDimension = 1280,
	quality = 0.78
): Promise<OptimizeResult> {
	let changed = 0;
	let before = 0;
	let after = 0;
	const sizes: Record<string, number> = {};

	for (const id of mediaIds(data)) {
		const blob = await loadImage(id);
		if (!blob) continue;
		before += blob.size;

		const file = new File([blob], 'memory', { type: blob.type || 'image/webp' });
		const compressed = await compressImage(file, maxDimension, quality);
		let result = blob;
		if (compressed.blob.size < blob.size) {
			result = compressed.blob;
			await saveImage(id, result);
			changed += 1;
		}

		after += result.size;
		sizes[id] = result.size;
	}

	return { changed, before, after, sizes };
}
