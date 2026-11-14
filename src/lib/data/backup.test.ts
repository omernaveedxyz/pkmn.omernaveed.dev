import { describe, expect, it } from 'vitest';
import type { AppData, Game } from '../types';
import { mediaIds } from './backup';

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
