import { describe, expect, it } from 'vitest';
import { importSummary } from './import-summary';

describe('importSummary', () => {
	it('reports a fully restored zip backup', () => {
		expect(importSummary({ ok: true, restoredImages: 2, expectedImages: 2 })).toBe(
			'Backup imported — your tracker has been replaced with 2 images.'
		);
	});

	it('reports partial restores and failures', () => {
		expect(importSummary({ ok: true, restoredImages: 1, expectedImages: 3 })).toBe(
			'Backup imported — your tracker has been replaced; 1 of 3 images restored.'
		);
		expect(importSummary({ ok: true, restoredImages: 0, expectedImages: 2 })).toBe(
			'Backup imported — your tracker has been replaced, but none of the 2 images could be saved.'
		);
	});

	it('handles backups without images', () => {
		expect(importSummary({ ok: true, restoredImages: null })).toBe(
			'Backup imported — your tracker has been replaced. No images were included in this backup.'
		);
		expect(importSummary({ ok: true, restoredImages: 0, expectedImages: 0 })).toBe(
			'Backup imported — your tracker has been replaced. No images were included.'
		);
	});

	it('reports media errors and first-time imports', () => {
		expect(importSummary({ ok: true, mediaError: true })).toBe(
			'Backup imported — your tracker has been replaced, but the images could not be saved to this browser.'
		);
		expect(importSummary({ ok: true, restoredImages: 1, expectedImages: 1 }, false)).toBe(
			'Backup imported with 1 image.'
		);
	});

	it('explains images kept only in memory', () => {
		expect(
			importSummary({ ok: true, restoredImages: 30, expectedImages: 30, volatileImages: 30 })
		).toBe(
			'Backup imported — your tracker has been replaced with 30 images, but this browser blocked permanent image storage (private browsing does this). They will disappear when you close this window, and private windows erase the rest of the tracker too — open the site in a normal window to keep everything.'
		);
	});
});
