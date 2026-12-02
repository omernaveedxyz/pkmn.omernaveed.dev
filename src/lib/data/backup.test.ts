import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import type { AppData, Game } from '../types';
import { mediaIds, readBackupFile } from './backup';

function game(partial: Partial<Game>): Game {
	return {
		id: partial.id ?? 'game',
		order: 1,
		title: 'Game',
		language: 'ENG',
		role: 'Traditional playthrough',
		goal: '',
		checklist: [],
		references: [],
		memories: [],
		...partial
	};
}

describe('mediaIds', () => {
	it('collects memory images and uploaded game icons', () => {
		const data: AppData = {
			schemaVersion: 2,
			rules: '',
			changelog: [],
			teams: [],
			generations: [
				{
					id: 'gen',
					number: 1,
					name: 'Generation 1',
					hardware: [],
					notes: [],
					references: [],
					games: [
						game({
							id: 'a',
							memories: [
								{ id: 'memory-1', caption: '', date: '2026-01-01', createdAt: '', mimeType: 'image/webp' }
							],
							icon: { kind: 'media', value: 'icon-media' }
						}),
						game({ id: 'b', icon: { kind: 'url', value: 'https://example.com/x.png' } })
					]
				}
			]
		};

		expect(mediaIds(data)).toEqual(['memory-1', 'icon-media']);
	});
});

describe('readBackupFile', () => {
	it('reads zip backups with their binary media', async () => {
		const data = {
			schemaVersion: 4,
			rules: '',
			generations: [],
			changelog: []
		};
		const bytes = zipSync({
			'data.json': strToU8(JSON.stringify(data)),
			'manifest.json': strToU8(
				JSON.stringify({
					format: 'pkmn-tracker-backup',
					version: 2,
					media: [{ id: 'm1', mimeType: 'image/webp', file: 'media/m1.webp' }]
				})
			),
			'media/m1.webp': new Uint8Array([1, 2, 3, 4])
		});

		const contents = await readBackupFile(new File([bytes], 'backup.zip'));
		expect(JSON.parse(contents.dataJson).schemaVersion).toBe(4);
		expect(contents.media).toHaveLength(1);
		expect(contents.media?.[0]?.id).toBe('m1');
		expect(contents.media?.[0]?.mimeType).toBe('image/webp');
		expect(contents.media?.[0]?.blob.size).toBe(4);
	});

	it('reads legacy JSON backups without extracted media', async () => {
		const data = { schemaVersion: 3, rules: '', generations: [], changelog: [] };
		const contents = await readBackupFile(new File([JSON.stringify(data)], 'backup.json'));
		expect(JSON.parse(contents.dataJson).schemaVersion).toBe(3);
		expect(contents.media).toBeUndefined();
	});
});
