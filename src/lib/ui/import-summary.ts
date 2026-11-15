import type { ImportResult } from '#lib/data/store.svelte';

/** Human-readable summary for a backup import result. */
export function importSummary(result: ImportResult, replaced = true): string {
	const base = replaced
		? 'Backup imported — your tracker has been replaced'
		: 'Backup imported';

	if (result.mediaError) {
		return `${base}, but the images could not be saved to this browser.`;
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
