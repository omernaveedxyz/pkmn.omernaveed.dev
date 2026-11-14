import type { AppData, ChecklistItem, Game, Generation, ItemState } from '../types';
import { daysBetween, todayISO } from './dates';

export interface Counts {
	done: number;
	todo: number;
	deferred: number;
	/** Leaves only — groups are rollups and never double-counted. */
	total: number;
}

export function emptyCounts(): Counts {
	return { done: 0, todo: 0, deferred: 0, total: 0 };
}

export function addCounts(a: Counts, b: Counts): Counts {
	return {
		done: a.done + b.done,
		todo: a.todo + b.todo,
		deferred: a.deferred + b.deferred,
		total: a.total + b.total
	};
}

export function countsForItems(items: ChecklistItem[]): Counts {
	const counts = emptyCounts();
	for (const item of items) {
		if (item.children.length > 0) {
			const childCounts = countsForItems(item.children);
			counts.done += childCounts.done;
			counts.todo += childCounts.todo;
			counts.deferred += childCounts.deferred;
			counts.total += childCounts.total;
		} else {
			counts.total += 1;
			if (item.state === 'done') counts.done += 1;
			else if (item.state === 'deferred') counts.deferred += 1;
			else counts.todo += 1;
		}
	}
	return counts;
}

/** Percentage of actionable (non-deferred) leaves that are done. */
export function percentOf(counts: Counts): number {
	const actionable = counts.done + counts.todo;
	if (actionable === 0) return counts.total > 0 ? 100 : 0;
	return Math.round((counts.done / actionable) * 1000) / 10;
}

export function gameCounts(game: Game): Counts {
	return countsForItems(game.checklist);
}

export function generationCounts(generation: Generation): Counts {
	return generation.games.reduce((acc, game) => addCounts(acc, gameCounts(game)), emptyCounts());
}

export function overallCounts(data: AppData): Counts {
	return data.generations.reduce(
		(acc, generation) => addCounts(acc, generationCounts(generation)),
		emptyCounts()
	);
}

/** Latest milestone time recorded on a completed leaf. */
export function latestMilestone(items: ChecklistItem[]): number | null {
	let latest: number | null = null;
	for (const item of items) {
		if (item.children.length > 0) {
			const childLatest = latestMilestone(item.children);
			if (childLatest !== null && (latest === null || childLatest > latest)) latest = childLatest;
		} else if (
			item.state === 'done' &&
			typeof item.playtimeAtCompletion === 'number' &&
			(latest === null || item.playtimeAtCompletion > latest)
		) {
			latest = item.playtimeAtCompletion;
		}
	}
	return latest;
}

export function gamePlaytime(game: Game): number | null {
	if (typeof game.totalPlaytime === 'number' && game.totalPlaytime > 0) return game.totalPlaytime;
	return latestMilestone(game.checklist);
}

export function generationPlaytime(generation: Generation): number {
	return generation.games.reduce((sum, game) => sum + (gamePlaytime(game) ?? 0), 0);
}

/** Calendar span of a generation: wall-clock days, ongoing when no end date. */
export function generationCalendar(
	generation: Generation
): { days: number; ongoing: boolean } | null {
	if (!generation.startDate) return null;
	const days = daysBetween(generation.startDate, generation.endDate ?? todayISO());
	if (days === null) return null;
	return { days, ongoing: !generation.endDate };
}

export function totalPlaytime(data: AppData): number {
	return data.generations.reduce((sum, generation) => sum + generationPlaytime(generation), 0);
}

/** Derived display state for a node: groups roll up their leaves. */
export function displayState(item: ChecklistItem): ItemState | 'mixed' {
	if (item.children.length === 0) return item.state;
	let done = 0;
	let todo = 0;
	let deferred = 0;
	for (const leaf of leaves(item)) {
		if (leaf.state === 'done') done += 1;
		else if (leaf.state === 'deferred') deferred += 1;
		else todo += 1;
	}
	if (done > 0 && todo === 0) return 'done';
	if (done > 0) return 'mixed';
	if (todo === 0 && deferred > 0) return 'deferred';
	return 'todo';
}

function leaves(item: ChecklistItem): ChecklistItem[] {
	if (item.children.length === 0) return [item];
	return item.children.flatMap(leaves);
}

/** Most relevant next step: the first todo leaf in generation/game order. */
export function nextUp(data: AppData): { generation: Generation; game: Game; item: ChecklistItem } | null {
	const generations = [...data.generations].sort((a, b) => a.number - b.number);
	for (const generation of generations) {
		const games = [...generation.games].sort((a, b) => a.order - b.order);
		for (const game of games) {
			const found = firstTodo(game.checklist);
			if (found) return { generation, game, item: found };
		}
	}
	return null;
}

function firstTodo(items: ChecklistItem[]): ChecklistItem | null {
	for (const item of items) {
		if (item.children.length > 0) {
			const found = firstTodo(item.children);
			if (found) return found;
		} else if (item.state === 'todo') {
			return item;
		}
	}
	return null;
}
