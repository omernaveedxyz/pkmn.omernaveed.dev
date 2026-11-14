import { describe, expect, it } from 'vitest';
import { normalizeAppData } from './validate';

describe('normalizeAppData', () => {
	it('rejects values that are not tracker data', () => {
		expect(() => normalizeAppData(null)).toThrow();
		expect(() => normalizeAppData('hello')).toThrow();
		expect(() => normalizeAppData([1, 2, 3])).toThrow();
		expect(() => normalizeAppData({})).toThrow();
	});

	it('fills in missing fields with safe defaults', () => {
		const data = normalizeAppData({
			generations: [
				{
					name: 'Generation 9',
					games: [
						{
							title: 'Game',
							checklist: [{ label: 'Thing', state: 'done' }]
						}
					]
				}
			],
			changelog: [{ text: 'Did something' }]
		});

		const game = data.generations[0].games[0];
		expect(data.schemaVersion).toBe(2);
		expect(data.rules).toBe('');
		expect(game.role).toBe('Traditional playthrough');
		expect(game.checklist[0].state).toBe('done');
		expect(game.checklist[0].id).toBeTruthy();
		expect(data.changelog[0].text).toBe('Did something');
	});

	it('coerces unknown item states to todo and drops junk', () => {
		const data = normalizeAppData({
			generations: [
				{
					name: 'G',
					games: [
						{
							checklist: [
								{ label: 'weird', state: 'party' },
								{ label: 'playtime', playtimeAtCompletion: 'nope' }
							]
						}
					]
				}
			],
			changelog: [],
			extra: 'ignored'
		});
		const checklist = data.generations[0].games[0].checklist;
		expect(checklist[0].state).toBe('todo');
		expect(checklist[1].playtimeAtCompletion).toBeUndefined();
	});

	it('normalizes memories and custom game icons', () => {
		const data = normalizeAppData({
			generations: [
				{
					games: [
						{
							memories: [{ caption: 'Team', date: '2026-01-02', sizeBytes: 1234 }],
							icon: { kind: 'url', value: 'https://example.com/icon.png' }
						},
						{ icon: { kind: 'nope', value: 'x' } }
					]
				}
			],
			changelog: []
		});
		const [game, broken] = data.generations[0].games;
		expect(game.memories).toHaveLength(1);
		expect(game.memories[0].caption).toBe('Team');
		expect(game.memories[0].id).toBeTruthy();
		expect(game.icon).toEqual({ kind: 'url', value: 'https://example.com/icon.png' });
		expect(broken.icon).toBeUndefined();
		expect(broken.memories).toEqual([]);
	});
});
