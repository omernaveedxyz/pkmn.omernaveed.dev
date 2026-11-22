import { describe, expect, it } from 'vitest';
import type { Game, OakChallenge, OakEntry, OakSection } from '../types';
import {
	isSectionComplete,
	oakCounts,
	oakGameSplit,
	oakPercent,
	oakProgressColor,
	oakSectionCounts,
	oakTemplateSections,
	oakTrackedKeys,
	serebiiPokedexUrl,
	shortGameLabel,
	sortGamesByLabel,
	sortOakEntries
} from './oak';

function section(entries: Array<{ status: 'todo' | 'caught' | 'evolve'; gameIds?: string[] }>): OakSection {
	return {
		id: 'section',
		name: 'Pre-Badge 1',
		entries: entries.map((entry, index) => ({
			id: `entry-${index}`,
			dex: index + 1,
			name: `Pokemon ${index + 1}`,
			status: entry.status,
			gameIds: entry.gameIds
		}))
	};
}

describe('oak counts', () => {
	it('buckets entries by status', () => {
		const counts = oakSectionCounts(
			section([{ status: 'caught' }, { status: 'evolve' }, { status: 'todo' }, { status: 'todo' }])
		);
		expect(counts).toEqual({ total: 4, caught: 1, evolve: 1, todo: 2 });
	});

	it('sums sections and computes a percentage', () => {
		const challenge = {
			sections: [section([{ status: 'caught' }, { status: 'todo' }]), section([{ status: 'caught' }])]
		};
		const counts = oakCounts(challenge);
		expect(counts).toEqual({ total: 3, caught: 2, evolve: 0, todo: 1 });
		expect(oakPercent(counts)).toBe(66.7);
		expect(oakPercent({ total: 0, caught: 0, evolve: 0, todo: 0 })).toBe(0);
	});
});

describe('isSectionComplete', () => {
	it('requires at least one entry and every entry caught', () => {
		expect(isSectionComplete(section([]))).toBe(false);
		expect(isSectionComplete(section([{ status: 'caught' }, { status: 'todo' }]))).toBe(false);
		expect(isSectionComplete(section([{ status: 'caught' }, { status: 'evolve' }]))).toBe(false);
		expect(isSectionComplete(section([{ status: 'caught' }, { status: 'caught' }]))).toBe(true);
	});
});

describe('oakGameSplit', () => {
	it('counts an entry in every game it is available in, plus the any-game bucket', () => {
		const challenge = {
			sections: [
				section([
					{ status: 'caught', gameIds: ['red', 'blue'] },
					{ status: 'todo', gameIds: ['blue'] },
					{ status: 'caught' }
				])
			]
		};
		const split = oakGameSplit(challenge);
		expect(split).toHaveLength(3);
		expect(split.find((bucket) => bucket.gameId === 'red')?.counts).toMatchObject({
			total: 1,
			caught: 1
		});
		expect(split.find((bucket) => bucket.gameId === 'blue')?.counts).toMatchObject({
			total: 2,
			caught: 1,
			todo: 1
		});
		expect(split.find((bucket) => bucket.gameId === undefined)?.counts).toMatchObject({
			total: 1,
			caught: 1
		});
	});
});

describe('oakTemplateSections', () => {
	it('uses the badge count per generation', () => {
		const gen1 = oakTemplateSections(1);
		expect(gen1).toHaveLength(10);
		expect(gen1[0]).toBe('Pre-Badge 1');
		expect(gen1[7]).toBe('Pre-Badge 8');
		expect(gen1[8]).toBe('Pre-Elite Four');
		expect(gen1[9]).toBe('Post-Game');

		expect(oakTemplateSections(2)).toHaveLength(18);
		expect(oakTemplateSections(99)).toHaveLength(10);
	});
});

describe('shortGameLabel', () => {
	it('strips the Pokémon/Version prefixes and keeps qualifiers', () => {
		expect(shortGameLabel('Pokémon Red Version')).toBe('Red');
		expect(shortGameLabel('Pokémon Blue Version (JPN)')).toBe('Blue (JPN)');
		expect(shortGameLabel('Pokémon Stadium (JPN)')).toBe('Stadium (JPN)');
	});
});

describe('oakTrackedKeys', () => {
	it('collects species and custom names across all sections', () => {
		const challenge: OakChallenge = {
			sections: [
				{
					id: 'a',
					name: 'A',
					entries: [{ id: '1', dex: 1, name: 'Bulbasaur', status: 'caught' }]
				},
				{
					id: 'b',
					name: 'B',
					entries: [{ id: '2', dex: 0, name: 'Custom Thing', status: 'todo' }]
				}
			]
		};
		expect(oakTrackedKeys(challenge)).toEqual(new Set(['dex:1', 'name:custom thing']));
	});
});

describe('sortOakEntries', () => {
	it('orders by national dex and puts custom names last, alphabetically', () => {
		const entries: OakEntry[] = [
			{ id: 'custom-z', dex: 0, name: 'Zeta Form', status: 'todo' },
			{ id: 'pikachu', dex: 25, name: 'Pikachu', status: 'todo' },
			{ id: 'bulbasaur', dex: 1, name: 'Bulbasaur', status: 'todo' },
			{ id: 'custom-a', dex: 0, name: 'Alpha Form', status: 'todo' },
			{ id: 'charmander', dex: 4, name: 'Charmander', status: 'todo' }
		];
		expect(sortOakEntries(entries).map((entry) => entry.id)).toEqual([
			'bulbasaur',
			'charmander',
			'pikachu',
			'custom-a',
			'custom-z'
		]);
	});
});

describe('oakProgressColor', () => {
	it('uses traffic-light thresholds', () => {
		expect(oakProgressColor(0)).toBe('#ef4444');
		expect(oakProgressColor(50)).toBe('#ef4444');
		expect(oakProgressColor(50.1)).toBe('#eab308');
		expect(oakProgressColor(99.9)).toBe('#eab308');
		expect(oakProgressColor(100)).toBe('#10b981');
	});
});

describe('serebiiPokedexUrl', () => {
	it('links to the matching generation Pokédex with padded dex numbers', () => {
		expect(serebiiPokedexUrl(164, 2)).toBe('https://www.serebii.net/pokedex-gs/164.shtml');
		expect(serebiiPokedexUrl(1, 1)).toBe('https://www.serebii.net/pokedex/001.shtml');
		expect(serebiiPokedexUrl(25, 5)).toBe('https://www.serebii.net/pokedex-bw/025.shtml');
		expect(serebiiPokedexUrl(1008, 9)).toBe('https://www.serebii.net/pokedex-sv/1008.shtml');
	});

	it('returns null for custom entries and unknown generations', () => {
		expect(serebiiPokedexUrl(0, 2)).toBeNull();
		expect(serebiiPokedexUrl(-1, 2)).toBeNull();
		expect(serebiiPokedexUrl(25, 0)).toBeNull();
		expect(serebiiPokedexUrl(25, 99)).toBeNull();
	});
});

function game(id: string, title: string): Game {
	return {
		id,
		order: 1,
		title,
		language: 'ENG',
		role: '',
		goal: '',
		checklist: [],
		references: [],
		memories: []
	};
}

describe('sortGamesByLabel', () => {
	it('orders games alphabetically by their short labels', () => {
		const games = [
			game('y', 'Pokémon Yellow Version'),
			game('b', 'Pokémon Blue Version'),
			game('bj', 'Pokémon Blue Version (JPN)'),
			game('r', 'Pokémon Red Version'),
			game('s', 'Pokémon Stadium'),
			game('sj', 'Pokémon Stadium (JPN)')
		];
		expect(sortGamesByLabel(games).map((entry) => entry.id)).toEqual([
			'b',
			'bj',
			'r',
			's',
			'sj',
			'y'
		]);
	});
});
