import { describe, expect, it } from 'vitest';
import { generationCounts, percentOf } from './completion';
import { EXAMPLE_ART, EXAMPLE_RULES, exampleData, pruneExample } from './example';
import items from './team/items.json';
import moves from './team/moves.json';
import species from './team/species.json';
import { normalizeAppData } from './validate';

describe('example template', () => {
	it('survives backup normalization unchanged', () => {
		const data = JSON.parse(JSON.stringify(exampleData()));
		expect(normalizeAppData(data)).toMatchObject(data);
	});

	it('shows one finished generation and one in progress', () => {
		const [finished, ongoing] = exampleData().generations;
		expect(percentOf(generationCounts(finished))).toBe(100);
		expect(finished.endDate).toBeDefined();
		expect(generationCounts(ongoing).todo).toBeGreaterThan(0);
		expect(ongoing.endDate).toBeUndefined();
	});

	it('uses unique ids and has art for every memory', () => {
		const ids = JSON.stringify(exampleData()).match(/"id":"[^"]+"/g) ?? [];
		expect(new Set(ids).size).toBe(ids.length);
		for (const generation of exampleData().generations) {
			for (const game of generation.games) {
				for (const memory of game.memories) expect(EXAMPLE_ART.has(memory.id)).toBe(true);
			}
		}
	});

	it('builds teams from the bundled team data', () => {
		for (const slot of exampleData().teams.flatMap((team) => team.slots)) {
			if (!slot) continue;
			const match = species.find((entry) => entry.id === slot.speciesId);
			expect(match).toMatchObject({ name: slot.name, dex: slot.dex, sprite: slot.sprite });
			for (const move of slot.moves) expect(moves.moves).toHaveProperty(move);
			if (slot.item) expect(JSON.stringify(items)).toContain(`"${slot.item}"`);
		}
	});

	it('clears its teams, history and rules once deleted', () => {
		const data = exampleData();
		data.changelog.push({ id: 'mine', date: '2026-01-01', text: 'My own entry' });

		data.generations.shift();
		pruneExample(data);
		expect(data.teams.map((team) => team.id)).toEqual(['example-team-2']);
		expect(data.rules).toBe(EXAMPLE_RULES);

		data.generations = [];
		pruneExample(data);
		expect(data.teams).toEqual([]);
		expect(data.changelog.map((entry) => entry.id)).toEqual(['mine']);
		expect(data.rules).toBe('');
	});
});
