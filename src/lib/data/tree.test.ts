import { describe, expect, it } from 'vitest';
import type { ChecklistItem } from '../types';
import { findItemPath, moveEntry, moveSibling, removeItem, reorderItem } from './tree';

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

describe('reorderItem', () => {
	function freshTree(): ChecklistItem[] {
		return [
			item('a', [item('a1'), item('a2', [item('a2x')])]),
			item('b'),
			item('c')
		];
	}

	it('moves root items before and after a sibling', () => {
		const before = freshTree();
		expect(reorderItem(before, 'c', 'a', 'before')).toBe(true);
		expect(before.map((entry) => entry.id)).toEqual(['c', 'a', 'b']);

		const after = freshTree();
		expect(reorderItem(after, 'a', 'c', 'after')).toBe(true);
		expect(after.map((entry) => entry.id)).toEqual(['b', 'c', 'a']);
	});

	it('moves nested items while keeping their subtree', () => {
		const tree = freshTree();
		expect(reorderItem(tree, 'a2', 'a1', 'before')).toBe(true);
		expect(tree[0].children.map((entry) => entry.id)).toEqual(['a2', 'a1']);
		expect(tree[0].children[0].children.map((entry) => entry.id)).toEqual(['a2x']);
	});

	it('rejects drops across nesting levels', () => {
		const tree = freshTree();
		expect(reorderItem(tree, 'a1', 'b', 'after')).toBe(false);
		expect(tree.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
		expect(tree[0].children.map((entry) => entry.id)).toEqual(['a1', 'a2']);
	});

	it('reports no-ops and unknown targets without changing the tree', () => {
		const tree = freshTree();
		expect(reorderItem(tree, 'a', 'b', 'before')).toBe(false);
		expect(reorderItem(tree, 'a', 'missing', 'after')).toBe(false);
		expect(tree.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
	});
});
