import { describe, expect, it } from 'vitest';
import type { ChecklistItem, Game, Generation } from '../types';
import {
	countsForItems,
	displayState,
	gamePlaytime,
	generationCalendar,
	generationCounts,
	generationPlaytime,
	nextUp,
	overallCounts,
	percentOf
} from './completion';

function item(partial: Partial<ChecklistItem>): ChecklistItem {
	return { id: partial.id ?? Math.random().toString(36), label: partial.label ?? 'x', state: 'todo', children: [], ...partial };
}

describe('countsForItems', () => {
	it('counts leaves only and buckets by state', () => {
		const counts = countsForItems([
			item({ state: 'done' }),
			item({ state: 'todo' }),
			item({
				children: [
					item({ state: 'done' }),
					item({ state: 'deferred' }),
					item({ state: 'todo' })
				]
			})
		]);
		expect(counts).toEqual({ done: 2, todo: 2, deferred: 1, total: 5 });
	});
});

describe('percentOf', () => {
	it('excludes deferred items from the denominator', () => {
		expect(percentOf({ done: 1, todo: 1, deferred: 5, total: 7 })).toBe(50);
	});

	it('treats an all-deferred checklist as complete', () => {
		expect(percentOf({ done: 0, todo: 0, deferred: 3, total: 3 })).toBe(100);
	});

	it('returns zero for an empty checklist', () => {
		expect(percentOf({ done: 0, todo: 0, deferred: 0, total: 0 })).toBe(0);
	});
});

describe('displayState', () => {
	it('rolls up leaves into a group state', () => {
		expect(displayState(item({ state: 'done' }))).toBe('done');
		expect(displayState(item({ state: 'deferred' }))).toBe('deferred');
		expect(
			displayState(
				item({ children: [item({ state: 'done' }), item({ state: 'done' })] })
			)
		).toBe('done');
		expect(
			displayState(
				item({ children: [item({ state: 'done' }), item({ state: 'todo' })] })
			)
		).toBe('mixed');
		expect(
			displayState(
				item({ children: [item({ state: 'deferred' }), item({ state: 'deferred' })] })
			)
		).toBe('deferred');
	});
});

function game(partial: Partial<Game> = {}): Game {
	return {
		id: partial.id ?? 'game',
		order: 1,
		title: 'Some Game',
		language: 'ENG',
		role: 'Traditional playthrough',
		goal: '',
		checklist: [],
		references: [],
		memories: [],
		...partial
	};
}

describe('playtime', () => {
	it('prefers the manual total over milestones', () => {
		const g = game({
			totalPlaytime: 600,
			checklist: [item({ state: 'done', playtimeAtCompletion: 120 })]
		});
		expect(gamePlaytime(g)).toBe(600);
	});

	it('falls back to the latest milestone', () => {
		const g = game({
			checklist: [
				item({ state: 'done', playtimeAtCompletion: 120 }),
				item({
					children: [
						item({ state: 'done', playtimeAtCompletion: 480 }),
						item({ state: 'done', playtimeAtCompletion: 300 }),
						item({ state: 'todo', playtimeAtCompletion: 999 })
					]
				})
			]
		});
		expect(gamePlaytime(g)).toBe(480);
	});

	it('sums game playtime per generation', () => {
		const generation: Generation = {
			id: 'gen',
			number: 1,
			name: 'Generation 1',
			hardware: [],
			notes: [],
			references: [],
			games: [game({ totalPlaytime: 100 }), game({ totalPlaytime: 50 })]
		};
		expect(generationPlaytime(generation)).toBe(150);
		expect(generationCounts(generation).total).toBe(0);
	});
});

describe('generationCalendar', () => {
	it('computes calendar days and ongoing spans', () => {
		const generation: Generation = {
			id: 'g',
			number: 1,
			name: 'Generation 1',
			hardware: [],
			notes: [],
			references: [],
			games: [],
			startDate: '2026-01-01',
			endDate: '2026-02-01'
		};
		expect(generationCalendar(generation)).toEqual({ days: 31, ongoing: false });
		expect(generationCalendar({ ...generation, endDate: undefined })?.ongoing).toBe(true);
		expect(generationCalendar({ ...generation, startDate: undefined })).toBeNull();
	});
});

describe('nextUp', () => {
	it('finds the first todo leaf in generation and game order', () => {
		const later = game({
			id: 'later',
			order: 2,
			checklist: [item({ id: 'later-item', state: 'todo' })]
		});
		const first = game({
			id: 'first',
			order: 1,
			checklist: [
				item({ state: 'done' }),
				item({ id: 'target', state: 'todo' }),
				item({ state: 'todo' })
			]
		});
		const data = {
			schemaVersion: 1,
			rules: '',
			changelog: [],
			teams: [],
			generations: [
				{ id: 'g2', number: 2, name: 'Gen 2', hardware: [], notes: [], references: [], games: [later] },
				{
					id: 'g1',
					number: 1,
					name: 'Gen 1',
					hardware: [],
					notes: [],
					references: [],
					games: [first]
				}
			]
		};
		expect(nextUp(data)?.item.id).toBe('target');
		expect(overallCounts(data)).toEqual({ done: 1, todo: 3, deferred: 0, total: 4 });
	});
});
