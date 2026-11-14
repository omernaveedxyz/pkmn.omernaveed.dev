import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	ItemState,
	Reference
} from '../types';
import { displayState, gameCounts, generationCounts, overallCounts } from './completion';
import { todayISO } from './dates';
import {
	createChangelogEntry,
	createGame,
	createGeneration,
	createItem,
	createReference,
	emptyData,
	exampleData
} from './defaults';
import { uid } from './ids';
import { findItem, leavesOf, moveEntry, moveSibling, removeItem } from './tree';
import { normalizeAppData } from './validate';

const STORAGE_KEY = 'pkmn-tracker-data';
const LAST_EXPORT_KEY = 'pkmn-tracker-last-export';

export interface ImportResult {
	ok: boolean;
	error?: string;
}

class TrackerStore {
	data = $state<AppData>(emptyData());
	loaded = $state(false);
	lastExportedAt = $state<string | null>(null);

	// ---------------------------------------------------------------- lifecycle

	init(): void {
		if (this.loaded) return;
		this.loaded = true;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) this.data = normalizeAppData(JSON.parse(raw));
			this.lastExportedAt = localStorage.getItem(LAST_EXPORT_KEY);
		} catch (error) {
			console.error('Could not load saved tracker data', error);
		}
	}

	private save(): void {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
		} catch (error) {
			console.error('Could not save tracker data', error);
		}
	}

	// --------------------------------------------------------------- accessors

	getGeneration(id: string): Generation | undefined {
		return this.data.generations.find((generation) => generation.id === id);
	}

	getGame(genId: string, gameId: string): Game | undefined {
		return this.getGeneration(genId)?.games.find((game) => game.id === gameId);
	}

	locateGame(gameId: string): { generation: Generation; game: Game } | null {
		for (const generation of this.data.generations) {
			const game = generation.games.find((candidate) => candidate.id === gameId);
			if (game) return { generation, game };
		}
		return null;
	}

	generationsSorted(): Generation[] {
		return [...this.data.generations].sort((a, b) => a.number - b.number);
	}

	gamesSorted(generation: Generation): Game[] {
		return [...generation.games].sort((a, b) => a.order - b.order);
	}

	// -------------------------------------------------------------- generations

	addGeneration(input: {
		number: number;
		name: string;
		hardware?: string[];
		notes?: string[];
	}): Generation {
		const generation = createGeneration({
			number: input.number,
			name: input.name,
			hardware: input.hardware ?? [],
			notes: input.notes ?? []
		});
		this.data.generations.push(generation);
		this.data.generations.sort((a, b) => a.number - b.number);
		this.save();
		return generation;
	}

	updateGeneration(id: string, patch: Partial<Pick<Generation, 'number' | 'name' | 'hardware' | 'notes'>>): void {
		const generation = this.getGeneration(id);
		if (!generation) return;
		Object.assign(generation, patch);
		this.save();
	}

	deleteGeneration(id: string): void {
		this.data.generations = this.data.generations.filter((generation) => generation.id !== id);
		this.save();
	}

	moveGeneration(id: string, direction: -1 | 1): void {
		const sorted = this.generationsSorted();
		const index = sorted.findIndex((generation) => generation.id === id);
		if (index === -1) return;
		const target = index + direction;
		if (target < 0 || target >= sorted.length) return;
		const a = sorted[index];
		const b = sorted[target];
		[a.number, b.number] = [b.number, a.number];
		this.data.generations.sort((x, y) => x.number - y.number);
		this.save();
	}

	// -------------------------------------------------------------------- games

	addGame(
		genId: string,
		input: {
			title: string;
			role: string;
			language: string;
			goal?: string;
			goalUrl?: string;
			totalPlaytime?: number;
		}
	): Game | null {
		const generation = this.getGeneration(genId);
		if (!generation) return null;
		const order = generation.games.reduce((max, game) => Math.max(max, game.order), 0) + 1;
		const game = createGame({
			order,
			title: input.title,
			role: input.role,
			language: input.language,
			goal: input.goal ?? '',
			goalUrl: input.goalUrl,
			totalPlaytime: input.totalPlaytime
		});
		generation.games.push(game);
		this.save();
		return game;
	}

	updateGame(
		genId: string,
		gameId: string,
		patch: Partial<Pick<Game, 'title' | 'role' | 'language' | 'goal' | 'goalUrl' | 'totalPlaytime'>>
	): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		Object.assign(game, patch);
		this.save();
	}

	deleteGame(genId: string, gameId: string): void {
		const generation = this.getGeneration(genId);
		if (!generation) return;
		generation.games = generation.games.filter((game) => game.id !== gameId);
		this.save();
	}

	moveGame(genId: string, gameId: string, direction: -1 | 1): void {
		const generation = this.getGeneration(genId);
		if (!generation) return;
		const sorted = this.gamesSorted(generation);
		const index = sorted.findIndex((game) => game.id === gameId);
		if (index === -1) return;
		const moved = moveEntry(sorted, index, direction);
		moved.forEach((game, position) => (game.order = position + 1));
		generation.games = moved;
		this.save();
	}

	// ---------------------------------------------------------------- checklist

	addItem(
		genId: string,
		gameId: string,
		parentItemId: string | null,
		input: Partial<Pick<ChecklistItem, 'label' | 'url' | 'note'>>
	): ChecklistItem | null {
		const game = this.getGame(genId, gameId);
		if (!game) return null;
		const item = createItem({
			label: input.label ?? 'New item',
			url: input.url,
			note: input.note
		});
		if (parentItemId) {
			const parent = findItem(game.checklist, parentItemId);
			if (!parent) return null;
			parent.children.push(item);
		} else {
			game.checklist.push(item);
		}
		this.save();
		return item;
	}

	updateItem(
		genId: string,
		gameId: string,
		itemId: string,
		patch: Partial<Pick<ChecklistItem, 'label' | 'url' | 'note'>>
	): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const item = findItem(game.checklist, itemId);
		if (!item) return;
		Object.assign(item, patch);
		this.save();
	}

	deleteItem(genId: string, gameId: string, itemId: string): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		game.checklist = removeItem(game.checklist, itemId);
		this.data.changelog = this.data.changelog.filter((entry) => entry.itemId !== itemId);
		this.save();
	}

	moveItem(genId: string, gameId: string, itemId: string, direction: -1 | 1): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		game.checklist = moveSibling(game.checklist, itemId, direction);
		this.save();
	}

	setItemState(genId: string, gameId: string, itemId: string, state: ItemState): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const item = findItem(game.checklist, itemId);
		if (!item) return;

		const leaves = leavesOf(item);
		const previous = new Map(leaves.map((leaf) => [leaf.id, leaf.state]));
		const today = todayISO();

		const apply = (node: ChecklistItem) => {
			node.state = state;
			if (state === 'done') {
				if (!node.completedAt) node.completedAt = today;
			} else {
				node.completedAt = undefined;
				node.playtimeAtCompletion = undefined;
			}
			node.children.forEach(apply);
		};
		apply(item);

		for (const leaf of leaves) {
			const before = previous.get(leaf.id) ?? 'todo';
			if (leaf.state === 'done' && before !== 'done') this.logCompletion(game, leaf, today);
			if (leaf.state !== 'done' && before === 'done') this.removeAutoEntry(leaf.id);
		}

		this.save();
	}

	toggleItem(genId: string, gameId: string, itemId: string): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const item = findItem(game.checklist, itemId);
		if (!item) return;
		const current = displayState(item);
		this.setItemState(genId, gameId, itemId, current === 'done' ? 'todo' : 'done');
	}

	setItemPlaytime(genId: string, gameId: string, itemId: string, minutes: number | null): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const item = findItem(game.checklist, itemId);
		if (!item) return;
		item.playtimeAtCompletion = minutes ?? undefined;
		this.save();
	}

	/** Change when an item was completed; keeps its auto changelog entry in sync. */
	setItemCompletionDate(genId: string, gameId: string, itemId: string, date: string | null): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const item = findItem(game.checklist, itemId);
		if (!item) return;
		item.completedAt = date ?? undefined;
		if (date) {
			for (const entry of this.data.changelog) {
				if (entry.auto && entry.itemId === item.id) entry.date = date;
			}
		}
		this.save();
	}

	private logCompletion(game: Game, item: ChecklistItem, date: string): void {
		const exists = this.data.changelog.some(
			(entry) => entry.auto && entry.itemId === item.id
		);
		if (exists) return;
		this.data.changelog.push(
			createChangelogEntry({
				date,
				text: `Completed ${item.label} in ${game.title}`,
				auto: true,
				itemId: item.id,
				gameId: game.id
			})
		);
	}

	private removeAutoEntry(itemId: string): void {
		this.data.changelog = this.data.changelog.filter(
			(entry) => !(entry.auto && entry.itemId === itemId)
		);
	}

	// -------------------------------------------------------------- references

	addReference(genId: string, gameId: string | null, input: { label: string; url: string; note?: string }): void {
		const target = gameId
			? this.getGame(genId, gameId)?.references
			: this.getGeneration(genId)?.references;
		if (!target) return;
		target.push(createReference({ label: input.label, url: input.url, note: input.note }));
		this.save();
	}

	updateReference(
		genId: string,
		gameId: string | null,
		referenceId: string,
		patch: Partial<Pick<Reference, 'label' | 'url' | 'note'>>
	): void {
		const target = gameId
			? this.getGame(genId, gameId)?.references
			: this.getGeneration(genId)?.references;
		const reference = target?.find((candidate) => candidate.id === referenceId);
		if (!reference) return;
		Object.assign(reference, patch);
		this.save();
	}

	deleteReference(genId: string, gameId: string | null, referenceId: string): void {
		const owner = gameId ? this.getGame(genId, gameId) : this.getGeneration(genId);
		if (!owner) return;
		owner.references = owner.references.filter((reference) => reference.id !== referenceId);
		this.save();
	}

	moveReference(genId: string, gameId: string | null, referenceId: string, direction: -1 | 1): void {
		const owner = gameId ? this.getGame(genId, gameId) : this.getGeneration(genId);
		if (!owner) return;
		const index = owner.references.findIndex((reference) => reference.id === referenceId);
		if (index === -1) return;
		owner.references = moveEntry(owner.references, index, direction);
		this.save();
	}

	// --------------------------------------------------------------- changelog

	addEntry(text: string, date = todayISO()): ChangelogEntry | null {
		const trimmed = text.trim();
		if (!trimmed) return null;
		const entry = createChangelogEntry({ date, text: trimmed });
		this.data.changelog.push(entry);
		this.save();
		return entry;
	}

	updateEntry(id: string, patch: Partial<Pick<ChangelogEntry, 'text' | 'date'>>): void {
		const entry = this.data.changelog.find((candidate) => candidate.id === id);
		if (!entry) return;
		Object.assign(entry, patch);
		// Keep a linked task's completion date consistent when an auto entry moves.
		if (patch.date && entry.auto && entry.itemId && entry.gameId) {
			const game = this.locateGame(entry.gameId)?.game;
			const item = game ? findItem(game.checklist, entry.itemId) : undefined;
			if (item && item.state === 'done') item.completedAt = patch.date;
		}
		this.save();
	}

	deleteEntry(id: string): void {
		this.data.changelog = this.data.changelog.filter((entry) => entry.id !== id);
		this.save();
	}

	// -------------------------------------------------------------------- data

	exportJSON(): string {
		return JSON.stringify(this.data, null, 2);
	}

	setRules(rules: string): void {
		this.data.rules = rules;
		this.save();
	}

	markExported(): void {
		this.lastExportedAt = todayISO();
		try {
			localStorage.setItem(LAST_EXPORT_KEY, this.lastExportedAt);
		} catch {
			/* ignore */
		}
	}

	importJSON(raw: string): ImportResult {
		try {
			const parsed = normalizeAppData(JSON.parse(raw));
			this.data = parsed;
			this.save();
			return { ok: true };
		} catch (error) {
			return {
				ok: false,
				error: error instanceof Error ? error.message : 'Could not read that file.'
			};
		}
	}

	loadExample(): void {
		const example = exampleData();
		this.data.generations = this.data.generations.filter(
			(generation) => generation.name !== 'Example Generation'
		);
		this.data.generations.push(example.generations[0]);
		this.data.changelog.push(...example.changelog);
		this.data.generations.sort((a, b) => a.number - b.number);
		this.save();
	}

	resetAll(): void {
		this.data = emptyData();
		try {
			localStorage.removeItem(STORAGE_KEY);
			localStorage.removeItem(LAST_EXPORT_KEY);
		} catch {
			/* ignore */
		}
		this.lastExportedAt = null;
	}

	// ------------------------------------------------------------------- stats

	stats() {
		return {
			overall: overallCounts(this.data),
			generation: (generation: Generation) => generationCounts(generation),
			game: (game: Game) => gameCounts(game)
		};
	}

	storageBytes(): number {
		try {
			return new Blob([JSON.stringify(this.data)]).size;
		} catch {
			return 0;
		}
	}
}

export const tracker = new TrackerStore();
export { uid };
