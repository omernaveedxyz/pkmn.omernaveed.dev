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
		expect(data.schemaVersion).toBe(5);
		expect(data.rules).toBe('');
		expect(data.teams).toEqual([]);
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

	it('normalizes the professor oak tracker and drops junk entries', () => {
		const data = normalizeAppData({
			generations: [
				{
					oak: {
						sections: [
							{
								name: 'Pre-Badge 1',
								entries: [
									{ dex: 25, name: 'Pikachu', status: 'evolve', gameIds: ['red', 'blue'] },
									{ dex: 1, name: 'Bulbasaur', status: 'caught', gameId: 'red' },
									{ dex: 4, name: 'Charmander', status: 'todo', gameIds: [], gameId: 'blue' },
									{ junk: true }
								]
							}
						]
					}
				}
			],
			changelog: [{ text: 'Completed Pre-Badge 1', oakSectionId: 's1', generationId: 'g1' }]
		});
		const oak = data.generations[0].oak;
		const entries = oak?.sections[0].entries ?? [];
		expect(oak?.sections).toHaveLength(1);
		expect(oak?.sections[0].name).toBe('Pre-Badge 1');
		expect(entries).toHaveLength(3);
		expect(entries[0]).toMatchObject({
			dex: 25,
			name: 'Pikachu',
			status: 'evolve',
			gameIds: ['red', 'blue']
		});
		expect(entries[1].gameIds).toEqual(['red']);
		expect(entries[2].gameIds).toEqual(['blue']);
		expect(data.changelog[0].oakSectionId).toBe('s1');
		expect(data.changelog[0].generationId).toBe('g1');
		expect(data.generations[0].unown).toBeUndefined();
	});

	it('normalizes the unown dex and drops unknown or duplicate forms', () => {
		const data = normalizeAppData({
			generations: [
				{
					unown: {
						sections: [
							{
								id: 'u1',
								name: 'Pre-Badge 1',
								entries: [
									{ id: 'e1', form: 'a', caught: true },
									{ id: 'e2', form: 'b' },
									{ id: 'e3', form: 'a', caught: true },
									{ id: 'e4', form: 'nope', caught: true },
									{ junk: true }
								]
							},
							{
								id: 'u2',
								name: 'Pre-Badge 2',
								entries: [{ id: 'e5', form: 'question', caught: true }]
							}
						]
					}
				}
			],
			changelog: [
				{
					text: 'Completed Pre-Badge 2 of the Unown Dex',
					unownSectionId: 'u2',
					generationId: 'g1'
				}
			]
		});
		const unown = data.generations[0].unown;
		expect(unown?.sections).toHaveLength(2);
		expect(unown?.sections[0].entries.map((entry) => entry.form)).toEqual(['a', 'b']);
		expect(unown?.sections[0].entries[0].caught).toBe(true);
		expect(unown?.sections[0].entries[1].caught).toBe(false);
		expect(unown?.sections[1].entries[0]).toMatchObject({ form: 'question', caught: true });
		expect(data.changelog[0].unownSectionId).toBe('u2');
		expect(data.changelog[0].generationId).toBe('g1');
	});

	it('migrates unown data nested inside an older oak tracker', () => {
		const data = normalizeAppData({
			generations: [
				{
					oak: {
						sections: [{ id: 's1', name: 'Pre-Badge 1', entries: [] }],
						unown: {
							sections: [
								{ id: 'u1', name: 'Old stage', entries: [{ id: 'e1', form: 'z', caught: true }] }
							]
						}
					}
				}
			],
			changelog: []
		});
		expect(data.generations[0].oak?.sections).toHaveLength(1);
		expect(data.generations[0].unown?.sections[0]).toMatchObject({
			name: 'Old stage',
			entries: [{ form: 'z', caught: true }]
		});
	});

	it('leaves oak absent when the tracker was never enabled', () => {
		const data = normalizeAppData({ generations: [{}], changelog: [] });
		expect(data.generations[0].oak).toBeUndefined();
	});

	it('normalizes saved teams and their slots', () => {
		const data = normalizeAppData({
			generations: [],
			changelog: [],
			teams: [
				{
					title: 'Kanto run',
					generation: 1,
					gameIds: ['a', 'a', 'b', 5],
					slots: [
						{
							speciesId: 'pikachu',
							dex: 25,
							name: 'Pikachu',
							sprite: 'pikachu',
							ability: 'Static',
							item: 'lightball',
							moves: ['thunderbolt', 'surf', 'thunderbolt', 'quickattack', 'irontail'],
							hiddenPower: { type: 'Fire', power: 68 }
						},
						{ name: 'no species' }
					]
				},
				{ generation: 42 }
			]
		});

		const [team, fallback] = data.teams;
		expect(team.slots).toHaveLength(6);
		expect(team.slots[0]).toMatchObject({
			speciesId: 'pikachu',
			ability: 'Static',
			item: 'lightball',
			moves: ['thunderbolt', 'surf', 'quickattack', 'irontail'],
			hiddenPower: { type: 'Fire', power: 68 }
		});
		expect(team.slots[1]).toBeNull();
		expect(team.gameIds).toEqual(['a', 'b']);
		expect(fallback.generation).toBe(9);
		expect(fallback.title).toBe('Untitled team');
		expect(fallback.slots.every((slot) => slot === null)).toBe(true);
	});
});
