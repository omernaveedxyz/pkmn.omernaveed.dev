import type { ImportResult } from '#lib/data/store.svelte';

/** Human-readable summary for a backup import result. */
export function importSummary(result: ImportResult, replaced = true): string {
	const base = replaced
		? 'Backup imported — your tracker has been replaced'
		: 'Backup imported';

	if (result.mediaError) {
		return `${base}, but the images could not be saved to this browser.`;
	}

	if (result.volatileImages && result.volatileImages > 0) {
		const count = result.volatileImages;
		return `${base} with ${count} image${count === 1 ? '' : 's'}, but this browser blocked permanent image storage (private browsing does this). They will disappear when you close this window, and private windows erase the rest of the tracker too — open the site in a normal window to keep everything.`;
	}

	const expected = result.expectedImages;
	const restored = result.restoredImages ?? 0;

	if (expected !== undefined) {
		if (expected === 0) return `${base}. No images were included.`;
		if (restored >= expected) {
			return `${base} with ${expected} image${expected === 1 ? '' : 's'}.`;
		}
		if (restored > 0) {
			return `${base}; ${restored} of ${expected} images restored.`;
		}
		return `${base}, but none of the ${expected} images could be saved.`;
	}

	if (result.restoredImages === null) {
		return `${base}. No images were included in this backup.`;
	}
	if (restored > 0) {
		return `${base} with ${restored} image${restored === 1 ? '' : 's'}.`;
	}
	return `${base}.`;
}
