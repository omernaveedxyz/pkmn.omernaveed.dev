import { describe, expect, it } from 'vitest';
import type { ChecklistItem } from '../types';
import { findItemPath, moveEntry, moveSibling, removeItem } from './tree';

function item(id: string, children: ChecklistItem[] = []): ChecklistItem {
	return { id, label: id, state: 'todo', children };
}

const tree = [
	item('a', [item('a1'), item('a2', [item('a2x')])]),
	item('b'),
	item('c')
];

describe('removeItem', () => {
	it('removes nested items without mutating the input', () => {
		const next = removeItem(tree, 'a2x');
		expect(findItemPath(next, 'a2x')).toBeNull();
		expect(findItemPath(tree, 'a2x')).not.toBeNull();
		expect(next[0].children[1].children).toHaveLength(0);
	});

	it('removes an entire subtree', () => {
		const next = removeItem(tree, 'a');
		expect(next.map((entry) => entry.id)).toEqual(['b', 'c']);
	});
});

describe('moveSibling', () => {
	it('moves within the same sibling list', () => {
		const next = moveSibling(tree, 'a2', -1);
		expect(next[0].children.map((entry) => entry.id)).toEqual(['a2', 'a1']);
	});

	it('moves a nested item inside its own parent', () => {
		const next = moveSibling(tree, 'a2x', 1);
		expect(next[0].children[1].children[0].id).toBe('a2x');
	});

	it('clamps at the edges', () => {
		expect(moveSibling(tree, 'a', -1)).toEqual(tree);
		expect(moveSibling(tree, 'c', 1)).toEqual(tree);
	});
});

describe('findItemPath', () => {
	it('returns ancestors through the item', () => {
		expect(findItemPath(tree, 'a2x')?.map((entry) => entry.id)).toEqual(['a', 'a2', 'a2x']);
		expect(findItemPath(tree, 'missing')).toBeNull();
	});
});

describe('moveEntry', () => {
	it('moves entries inside a plain list and clamps at the edges', () => {
		expect(moveEntry(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
		expect(moveEntry(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
		expect(moveEntry(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
		expect(moveEntry(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
	});
});
