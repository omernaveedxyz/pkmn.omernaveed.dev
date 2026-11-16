import type { ChecklistItem } from '../types';

/** Depth-first traversal, invoking cb with the item and its parent (null at the root). */
export function walkItems(
	items: ChecklistItem[],
	cb: (item: ChecklistItem, parent: ChecklistItem | null) => void,
	parent: ChecklistItem | null = null
): void {
	for (const item of items) {
		cb(item, parent);
		walkItems(item.children, cb, item);
	}
}

export function findItem(items: ChecklistItem[], id: string): ChecklistItem | undefined {
	let found: ChecklistItem | undefined;
	walkItems(items, (item) => {
		if (item.id === id) found = item;
	});
	return found;
}

/** Ancestor path to the item, ending with the item itself. */
export function findItemPath(items: ChecklistItem[], id: string): ChecklistItem[] | null {
	for (const item of items) {
		if (item.id === id) return [item];
		const childPath = findItemPath(item.children, id);
		if (childPath) return [item, ...childPath];
	}
	return null;
}

/** Immutably remove an item (and its subtree) by id. */
export function removeItem(items: ChecklistItem[], id: string): ChecklistItem[] {
	return items
		.filter((item) => item.id !== id)
		.map((item) => ({ ...item, children: removeItem(item.children, id) }));
}

export function isLeaf(item: ChecklistItem): boolean {
	return item.children.length === 0;
}

export function leavesOf(item: ChecklistItem): ChecklistItem[] {
	const leaves: ChecklistItem[] = [];
	walkItems([item], (candidate) => {
		if (isLeaf(candidate)) leaves.push(candidate);
	});
	return leaves;
}

/** Reorder an item within its sibling list. */
export function moveSibling(
	items: ChecklistItem[],
	id: string,
	direction: -1 | 1
): ChecklistItem[] {
	const index = items.findIndex((item) => item.id === id);
	if (index !== -1) {
		const target = index + direction;
		if (target < 0 || target >= items.length) return items;
		const next = [...items];
		[next[index], next[target]] = [next[target], next[index]];
		return next;
	}
	return items.map((item) => ({ ...item, children: moveSibling(item.children, id, direction) }));
}

/** Reorder a list entry (plain arrays such as games or references). */
export function moveEntry<T>(list: T[], index: number, direction: -1 | 1): T[] {
	const target = index + direction;
	if (target < 0 || target >= list.length) return list;
	const next = [...list];
	[next[index], next[target]] = [next[target], next[index]];
	return next;
}

/**
 * Moves an item before or after one of its siblings (same parent). Returns true
 * when the order changed; invalid cross-level drops leave the tree untouched.
 */
export function reorderItem(
	items: ChecklistItem[],
	id: string,
	targetId: string,
	position: 'before' | 'after'
): boolean {
	if (id === targetId) return false;
	const sourcePath = findItemPath(items, id);
	const targetPath = findItemPath(items, targetId);
	if (!sourcePath || !targetPath) return false;
	if (sourcePath.length !== targetPath.length) return false;

	const sourceParent = sourcePath[sourcePath.length - 2];
	const targetParent = targetPath[targetPath.length - 2];
	if ((sourceParent?.id ?? null) !== (targetParent?.id ?? null)) return false;

	const siblings = sourceParent ? sourceParent.children : items;
	const from = siblings.findIndex((item) => item.id === id);
	if (from === -1) return false;
	const [moved] = siblings.splice(from, 1);
	let insert = siblings.findIndex((item) => item.id === targetId);
	if (insert === -1) {
		siblings.splice(from, 0, moved);
		return false;
	}
	if (position === 'after') insert += 1;
	siblings.splice(insert, 0, moved);
	return insert !== from;
}
