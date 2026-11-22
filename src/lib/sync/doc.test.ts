import { describe, expect, it } from 'vitest';
import { exampleData } from '#lib/data/defaults';
import {
	createTrackerDoc,
	decodeTrackerDoc,
	encodeTrackerDoc,
	mergeTrackerDocs,
	trackerData,
	updateTrackerDoc
} from './doc';

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

/** Simulates a second device that has pulled the exact same CRDT document. */
function cloneDoc(doc: ReturnType<typeof createTrackerDoc>) {
	return decodeTrackerDoc(encodeTrackerDoc(doc));
}

describe('tracker CRDT', () => {
	it('applies local changes and merges concurrent edits from two devices', () => {
		const base = exampleData();
		const shared = createTrackerDoc(base);
		const leftDoc = cloneDoc(shared);
		const rightDoc = cloneDoc(shared);

		const leftData = clone(base);
		const rightData = clone(base);
		leftData.generations[0].games[0].title = 'Left edit';
		leftData.generations[0].games[0].checklist[0].state = 'todo';
		rightData.rules = 'Right rules';
		rightData.generations[0].games[0].checklist[1].children[0].state = 'todo';

		const merged = mergeTrackerDocs(
			updateTrackerDoc(leftDoc, leftData),
			updateTrackerDoc(rightDoc, rightData)
		);
		const result = trackerData(merged);
		const game = result.generations[0].games[0];

		expect(game.title).toBe('Left edit');
		expect(game.checklist[0].state).toBe('todo');
		expect(game.checklist[1].children[0].state).toBe('todo');
		expect(result.rules).toBe('Right rules');
	});

	it('handles list reorders without losing entities', () => {
		const base = exampleData();
		const doc = createTrackerDoc(base);
		const next = clone(base);
		const checklist = next.generations[0].games[0].checklist;
		const [moved] = checklist.splice(2, 1);
		checklist.unshift(moved);

		const result = trackerData(updateTrackerDoc(doc, next));
		expect(result.generations[0].games[0].checklist.map((item) => item.label)).toEqual([
			'Collect every item in the region',
			'Pre-Badge 1 (Caught 10)',
			'Badge 1',
			'Optional side quest'
		]);
	});

	it('reconciles large keyed lists by id', () => {
		const base = clone(exampleData());
		base.generations[0].games[0].checklist = Array.from({ length: 200 }, (_, index) => ({
			id: `item-${index}`,
			label: `Item ${index}`,
			state: index % 2 === 0 ? 'todo' : 'done',
			children: []
		}));
		const doc = createTrackerDoc(base);
		const next = clone(base);
		const checklist = next.generations[0].games[0].checklist;
		checklist[10].state = 'done';
		checklist.splice(5, 3);
		checklist.push({ id: 'item-new', label: 'New item', state: 'todo', children: [] });

		const result = trackerData(updateTrackerDoc(doc, next));
		const items = result.generations[0].games[0].checklist;

		expect(items).toHaveLength(198);
		expect(items.find((item) => item.id === 'item-10')?.state).toBe('done');
		expect(items.some((item) => item.id === 'item-5')).toBe(false);
		expect(items.map((item) => item.id)).toEqual(checklist.map((item) => item.id));
	});

	it('drops undefined fields instead of storing them', () => {
		const base = exampleData();
		const doc = createTrackerDoc(base);
		const next = clone(base);
		next.generations[0].games[0].goalUrl = undefined;
		next.generations[0].games[0].totalPlaytime = undefined;
		const result = trackerData(updateTrackerDoc(doc, next)) as typeof base & {
			generations: Array<{ games: Array<Record<string, unknown>> }>;
		};
		const game = result.generations[0].games[0];
		expect('goalUrl' in game).toBe(false);
		expect('totalPlaytime' in game).toBe(false);
	});
});
