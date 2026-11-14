import type { AppData } from '../types';
import { base64ToBlob, blobToBase64, clearImages, loadImage, saveImage } from './media';

interface MediaEntry {
	id: string;
	mimeType: string;
	data: string;
}

interface BackupDocument extends AppData {
	media?: MediaEntry[];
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
 * Serializes the tracker data plus every memory image (base64) into one backup
 * file. Images stay out of localStorage — they only appear in the download.
 */
export async function buildBackup(data: AppData): Promise<{ json: string; memoryCount: number }> {
	const media: MediaEntry[] = [];
	for (const id of mediaIds(data)) {
		const blob = await loadImage(id);
		if (!blob) continue;
		media.push({
			id,
			mimeType: blob.type || 'application/octet-stream',
			data: await blobToBase64(blob)
		});
	}

	const document: BackupDocument = { ...data, media };
	return { json: JSON.stringify(document, null, 2), memoryCount: media.length };
}

/**
 * Restores images from a backup file. Returns null when the backup predates
 * image support (no `media` field), in which case existing images are kept.
 */
export async function importBackupMedia(raw: string, data: AppData): Promise<number | null> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== 'object') return null;
	const media = (parsed as { media?: unknown }).media;
	if (!Array.isArray(media)) return null;

	const validIds = new Set(mediaIds(data));
	await clearImages();

	let restored = 0;
	for (const entry of media) {
		if (!entry || typeof entry !== 'object') continue;
		const { id, mimeType, data: payload } = entry as Record<string, unknown>;
		if (typeof id !== 'string' || typeof payload !== 'string' || !validIds.has(id)) continue;
		await saveImage(
			id,
			base64ToBlob(payload, typeof mimeType === 'string' ? mimeType : 'application/octet-stream')
		);
		restored += 1;
	}
	return restored;
}
