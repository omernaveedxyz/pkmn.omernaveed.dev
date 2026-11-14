import { describe, expect, it } from 'vitest';
import { base64ToBlob, blobToBase64 } from './media';

describe('backup image encoding', () => {
	it('round-trips binary image data through base64', async () => {
		const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
		const blob = new Blob([bytes], { type: 'image/webp' });

		const base64 = await blobToBase64(blob);
		const restored = base64ToBlob(base64, 'image/webp');
		const restoredBytes = new Uint8Array(await restored.arrayBuffer());

		expect([...restoredBytes]).toEqual([...bytes]);
		expect(restored.type).toBe('image/webp');
	});
});
