import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	GameIcon,
	ItemState,
	Memory,
	OakEntry,
	OakSection,
	OakStatus,
	Reference,
	Team,
	TeamSlot,
	UnownSection
} from '../types';
import { displayState, gameCounts, generationCounts, overallCounts } from './completion';
import {
	applyBackupMedia,
	importBackupMedia,
	optimizeMedia,
	type BackupMediaEntry,
	type OptimizeResult
} from './backup';
import { todayISO } from './dates';
import {
	createChangelogEntry,
	createGame,
	createGeneration,
	createItem,
	createReference,
	createTeam,
	emptyData
} from './defaults';
import {
	EXAMPLE_ART,
	EXAMPLE_GENERATION_NAMES,
	exampleData,
	isExampleId,
	pruneExample
} from './example';
import { addExampleImages } from './example-media';
import { uid } from './ids';
import { clearImages, deleteImages } from './media';
import { isSectionComplete, oakEntryKey } from './oak';
import { findItem, leavesOf, moveEntry, moveSibling, removeItem, reorderItem, walkItems } from './tree';
import { isUnownFormId, isUnownSectionComplete, unownTrackedForms } from './unown';
import { normalizeAppData } from './validate';
import { DocWorkerClient } from '#lib/sync/doc-worker-client';
import type { WorkerDataUpdate } from '#lib/sync/doc-worker-protocol';

const STORAGE_KEY = 'pkmn-tracker-data';
const DATA_UPDATED_KEY = 'pkmn-tracker-updated';
const LAST_EXPORT_KEY = 'pkmn-tracker-last-export';
const CHANGELOG_SYNC_KEY = 'pkmn-changelog-sync-v1';

export interface ImportResult {
	ok: boolean;
	error?: string;
	/** null when the backup predates image support; number of images otherwise. */
	restoredImages?: number | null;
	/** How many images the backup contained (zip/legacy with media). */
	expectedImages?: number;
	/** How many restored images could only be kept in memory. */
	volatileImages?: number;
	mediaError?: boolean;
}

class TrackerStore {
	data = $state<AppData>(emptyData());
	loaded = $state(false);
	lastExportedAt = $state<string | null>(null);

	private documents = new DocWorkerClient();
	private docUpdatedAt = 0;
	private docDirty = false;
	private docFlushTimer: ReturnType<typeof setTimeout> | null = null;
	private docMaxTimer: ReturnType<typeof setTimeout> | null = null;
	private docIdleHandle: number | null = null;
	private updatesInFlight = 0;
	private pendingWorkerData: WorkerDataUpdate | null = null;
	private localDocListeners = new Set<() => void>();

	// ---------------------------------------------------------------- lifecycle

	async init(): Promise<void> {
		if (this.loaded) return;
		this.listenForCrossTabChanges();
		window.addEventListener('pagehide', this.handlePageHide);
		document.addEventListener('visibilitychange', this.handleVisibilityPersist);
		let workerStarted = false;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			const localUpdatedAt = Number(localStorage.getItem(DATA_UPDATED_KEY) ?? 0);
			const localData = raw ? normalizeAppData(JSON.parse(raw)) : null;
			// The worker owns the CRDT document, its IndexedDB record and all
			// Automerge work. This thread only supplies the JSON cache.
			this.documents.onData = this.handleWorkerData;
			this.documents.onAck = this.handleWorkerAck;
			await this.documents.init(localData, localUpdatedAt);
			workerStarted = true;
			this.lastExportedAt = localStorage.getItem(LAST_EXPORT_KEY);
			// One-time backfill: earlier versions only updated existing auto entries
			// when a completion date was edited, so dates added back then had no
			// changelog entry. Create the missing entries once.
			if (!localStorage.getItem(CHANGELOG_SYNC_KEY)) {
				const changes = this.ensureCompletionEntries();
				localStorage.setItem(CHANGELOG_SYNC_KEY, '1');
				if (changes > 0) this.save();
			}
		} catch (error) {
			console.error('Could not load saved tracker data', error);
			if (!workerStarted) {
				// Keep the app usable from the JSON cache even if the document
				// worker is unavailable (for example a restricted browser context).
				try {
					const raw = localStorage.getItem(STORAGE_KEY);
					this.data = raw ? normalizeAppData(JSON.parse(raw)) : emptyData();
				} catch {
					this.data = emptyData();
				}
			}
		}
		this.loaded = true;
	}

	private handleWorkerAck = (update: WorkerDataUpdate | null): void => {
		this.updatesInFlight = Math.max(0, this.updatesInFlight - 1);
		this.notifyLocalDoc();
		if (!update) return;
		if (this.docDirty) {
			this.pendingWorkerData = update;
			return;
		}
		this.pendingWorkerData = null;
		this.applyWorkerData(update);
	};

	private handleWorkerData = (update: WorkerDataUpdate): void => {
		if (this.docDirty || this.updatesInFlight > 0) {
			// Applying now would drop local edits that have not reached the worker
			// yet. A later acknowledgement carries the fully merged document.
			this.pendingWorkerData = update;
			return;
		}
		this.pendingWorkerData = null;
		this.applyWorkerData(update);
	};

	private applyWorkerData(update: WorkerDataUpdate): void {
		this.data = update.data;
		this.docUpdatedAt = update.updatedAt;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(update.data));
			localStorage.setItem(DATA_UPDATED_KEY, String(update.updatedAt));
		} catch {
			/* ignore quota errors */
		}
	}

	private notifyLocalDoc(): void {
		for (const listener of this.localDocListeners) listener();
	}

	/** Subscribe to locally-originated CRDT changes (not remote merges). */
	onLocalDocChange(listener: () => void): () => void {
		this.localDocListeners.add(listener);
		return () => this.localDocListeners.delete(listener);
	}

	/** Encoded current CRDT state for cloud sync. */
	async docBinary(): Promise<Uint8Array> {
		this.flushDoc();
		return this.documents.encode();
	}

	/** Merge remote CRDT bytes (cloud or another tab) into local state. */
	async mergeDoc(bytes: Uint8Array, broadcast = true): Promise<void> {
		// Fold any not-yet-flushed local edits into the doc before merging.
		this.flushDoc();
		await this.documents.merge(bytes, broadcast);
	}

	/** Adopt a remote CRDT document wholesale (first sync on a paired device). */
	async replaceDoc(bytes: Uint8Array, broadcast = true): Promise<void> {
		await this.documents.replace(bytes, broadcast);
	}

	private save(): void {
		try {
			this.docUpdatedAt = Date.now();
			this.docDirty = true;
			this.scheduleDocFlush();
		} catch (error) {
			console.error('Could not save tracker data', error);
		}
	}

	private cancelDocFlushTimer(): void {
		if (this.docFlushTimer) clearTimeout(this.docFlushTimer);
		this.docFlushTimer = null;
		if (this.docIdleHandle !== null && typeof cancelIdleCallback === 'function') {
			cancelIdleCallback(this.docIdleHandle);
		}
		this.docIdleHandle = null;
	}

	private cancelDocFlush(): void {
		this.cancelDocFlushTimer();
		if (this.docMaxTimer) clearTimeout(this.docMaxTimer);
		this.docMaxTimer = null;
	}

	private scheduleDocFlush(): void {
		this.cancelDocFlushTimer();
		// A sustained burst of selections keeps resetting the quiet timer. Flush
		// at least every few seconds so data still reaches storage, other tabs
		// and synced devices while the user keeps interacting.
		if (this.docDirty && this.docMaxTimer === null) {
			this.docMaxTimer = setTimeout(() => {
				this.docMaxTimer = null;
				this.flushDoc();
			}, 5000);
		}
		// Wait for a short pause in interaction, then run the remaining main-thread
		// work (snapshot + JSON cache) when the browser is idle. The CRDT work is
		// handled entirely by the document worker.
		this.docFlushTimer = setTimeout(() => {
			this.docFlushTimer = null;
			if (typeof requestIdleCallback === 'function') {
				this.docIdleHandle = requestIdleCallback(
					() => {
						this.docIdleHandle = null;
						this.flushDoc();
					},
					{ timeout: 1200 }
				);
			} else {
				this.flushDoc();
			}
		}, 300);
	}

	private flushDoc(): void {
		this.cancelDocFlush();
		if (!this.docDirty) return;
		try {
			const snapshot = $state.snapshot(this.data) as AppData;
			// Keep the synchronous JSON cache for instant startup and crash safety;
			// the worker owns the CRDT update itself.
			localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
			localStorage.setItem(DATA_UPDATED_KEY, String(this.docUpdatedAt));
			this.docDirty = false;
			this.updatesInFlight += 1;
			void this.documents.update(snapshot, this.docUpdatedAt).catch((error) => {
				this.updatesInFlight = Math.max(0, this.updatesInFlight - 1);
				console.error('Could not update the local CRDT document', error);
				this.docDirty = true;
				this.scheduleDocFlush();
			});
		} catch (error) {
			console.error('Could not persist tracker data', error);
			this.scheduleDocFlush();
		}
	}

	/** Persist the JSON cache synchronously when the page is backgrounded/closing. */
	private persistJsonNow(): void {
		if (!this.docDirty) return;
		try {
			const snapshot = $state.snapshot(this.data) as AppData;
			this.docUpdatedAt = Date.now();
			localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
			localStorage.setItem(DATA_UPDATED_KEY, String(this.docUpdatedAt));
		} catch (error) {
			console.error('Could not persist tracker data', error);
		}
	}

	private handlePageHide = (): void => {
		this.persistJsonNow();
	};

	private handleVisibilityPersist = (): void => {
		if (document.visibilityState === 'hidden') this.persistJsonNow();
	};

	private handleStorageChange = (event: StorageEvent): void => {
		if (!this.loaded) return;
		if (event.storageArea && event.storageArea !== window.localStorage) return;

		if (event.key === STORAGE_KEY) {
			// The worker's BroadcastChannel carries document changes. Only fall back
			// to the JSON cache when the channel is unavailable.
			if (typeof BroadcastChannel !== 'undefined') {
				if (event.newValue !== null) return;
				this.replaceWithEmpty();
				return;
			}
			if (event.newValue === null) {
				this.replaceWithEmpty();
				return;
			}
			try {
				const next = normalizeAppData(JSON.parse(event.newValue));
				this.cancelDocFlush();
				this.data = next;
				this.docDirty = true;
				this.flushDoc();
			} catch (error) {
				console.error('Could not sync tracker data from another tab', error);
			}
			return;
		}

		if (event.key === LAST_EXPORT_KEY) {
			this.lastExportedAt = event.newValue;
			return;
		}

		// storage.clear() clears every key in another tab.
		if (event.key === null) {
			this.lastExportedAt = null;
			this.replaceWithEmpty();
		}
	};

	private replaceWithEmpty(): void {
		this.cancelDocFlush();
		this.docDirty = false;
		this.pendingWorkerData = null;
		this.updatesInFlight = 0;
		this.data = emptyData();
		this.docUpdatedAt = Date.now();
		void this.documents.reset(emptyData(), this.docUpdatedAt);
	}

	/** Keeps every open tab in sync when another tab saves or clears data. */
	private listenForCrossTabChanges(): void {
		if (typeof window === 'undefined') return;
		window.addEventListener('storage', this.handleStorageChange);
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
		startDate?: string;
		endDate?: string;
		hardware?: string[];
		notes?: string[];
	}): Generation {
		const generation = createGeneration({
			number: input.number,
			name: input.name,
			startDate: input.startDate,
			endDate: input.endDate,
			hardware: input.hardware ?? [],
			notes: input.notes ?? []
		});
		this.data.generations.push(generation);
		this.data.generations.sort((a, b) => a.number - b.number);
		this.save();
		return generation;
	}

	updateGeneration(
		id: string,
		patch: Partial<
			Pick<Generation, 'number' | 'name' | 'hardware' | 'notes' | 'startDate' | 'endDate'>
		>
	): void {
		const generation = this.getGeneration(id);
		if (!generation) return;
		Object.assign(generation, patch);
		this.save();
	}

	deleteGeneration(id: string): void {
		const generation = this.getGeneration(id);
		const imageIds =
			generation?.games.flatMap((game) => [
				...game.memories.map((memory) => memory.id),
				...(game.icon?.kind === 'media' ? [game.icon.value] : [])
			]) ?? [];
		const gameIds = new Set(generation?.games.map((game) => game.id) ?? []);
		this.data.generations = this.data.generations.filter((candidate) => candidate.id !== id);
		for (const team of this.data.teams) {
			team.gameIds = team.gameIds.filter((gameId) => !gameIds.has(gameId));
		}
		if (isExampleId(id)) pruneExample(this.data);
		this.save();
		void deleteImages(imageIds);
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
			icon?: GameIcon;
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
			totalPlaytime: input.totalPlaytime,
			icon: input.icon
		});
		generation.games.push(game);
		this.save();
		return game;
	}

	updateGame(
		genId: string,
		gameId: string,
		patch: Partial<
			Pick<Game, 'title' | 'role' | 'language' | 'goal' | 'goalUrl' | 'totalPlaytime' | 'icon'>
		>
	): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const previousIcon = game.icon;
		Object.assign(game, patch);
		if (previousIcon?.kind === 'media') {
			const next = game.icon;
			if (!next || next.kind !== 'media' || next.value !== previousIcon.value) {
				void deleteImages([previousIcon.value]);
			}
		}
		this.save();
	}

	deleteGame(genId: string, gameId: string): void {
		const generation = this.getGeneration(genId);
		if (!generation) return;
		const game = generation.games.find((candidate) => candidate.id === gameId);
		const imageIds = [
			...(game?.memories.map((memory) => memory.id) ?? []),
			...(game?.icon?.kind === 'media' ? [game.icon.value] : [])
		];
		generation.games = generation.games.filter((candidate) => candidate.id !== gameId);
		for (const team of this.data.teams) {
			team.gameIds = team.gameIds.filter((id) => id !== gameId);
		}
		this.save();
		void deleteImages(imageIds);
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

	// ------------------------------------------------------------------- teams

	getTeam(id: string): Team | undefined {
		return this.data.teams.find((team) => team.id === id);
	}

	/** Most recently edited first. */
	teamsSorted(): Team[] {
		return [...this.data.teams].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
	}

	teamsForGame(gameId: string): Team[] {
		return this.teamsSorted().filter((team) => team.gameIds.includes(gameId));
	}

	/** Teams whose built-for generation matches a generation number. */
	teamsForGeneration(number: number): Team[] {
		return this.teamsSorted().filter((team) => team.generation === number);
	}

	addTeam(input: { title?: string; generation?: number } = {}): Team {
		const team = createTeam({
			title: input.title?.trim() || 'New team',
			generation: input.generation
		});
		this.data.teams.push(team);
		this.save();
		return team;
	}

	/** Changes the title or notes only; use {@link setTeamGeneration} for the generation. */
	updateTeam(id: string, patch: Partial<Pick<Team, 'title' | 'notes'>>): void {
		const team = this.getTeam(id);
		if (!team) return;
		Object.assign(team, patch);
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	deleteTeam(id: string): void {
		this.data.teams = this.data.teams.filter((team) => team.id !== id);
		this.save();
	}

	duplicateTeam(id: string): Team | null {
		const source = this.getTeam(id);
		if (!source) return null;
		const copy = createTeam({
			title: `${source.title} (copy)`,
			generation: source.generation,
			notes: source.notes,
			slots: source.slots.map((slot) =>
				slot
					? {
							...slot,
							moves: [...slot.moves],
							hiddenPower: slot.hiddenPower ? { ...slot.hiddenPower } : undefined
						}
					: null
			),
			gameIds: [...source.gameIds]
		});
		this.data.teams.push(copy);
		this.save();
		return copy;
	}

	setTeamSlot(teamId: string, index: number, slot: TeamSlot | null): void {
		const team = this.getTeam(teamId);
		if (!team || index < 0 || index > 5) return;
		team.slots[index] = slot;
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	/** Changes the built-for generation and the slots in one save (used after sanitizing). */
	setTeamGeneration(teamId: string, generation: number, slots: (TeamSlot | null)[]): void {
		const team = this.getTeam(teamId);
		if (!team) return;
		team.generation = generation;
		team.slots = slots;
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	/** Replaces every slot in one save (Showdown import). */
	setTeamSlots(teamId: string, slots: (TeamSlot | null)[]): void {
		const team = this.getTeam(teamId);
		if (!team) return;
		team.slots = slots;
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	updateTeamSlot(teamId: string, index: number, patch: Partial<TeamSlot>): void {
		const team = this.getTeam(teamId);
		const slot = team?.slots[index];
		if (!team || !slot) return;
		Object.assign(slot, patch);
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	setTeamGames(teamId: string, gameIds: string[]): void {
		const team = this.getTeam(teamId);
		if (!team) return;
		team.gameIds = [...new Set(gameIds.filter(Boolean))];
		team.updatedAt = new Date().toISOString();
		this.save();
	}

	toggleTeamGame(teamId: string, gameId: string): void {
		const team = this.getTeam(teamId);
		if (!team) return;
		team.gameIds = team.gameIds.includes(gameId)
			? team.gameIds.filter((id) => id !== gameId)
			: [...team.gameIds, gameId];
		team.updatedAt = new Date().toISOString();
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

	/** Drag-and-drop reorder within a sibling list. */
	moveItemTo(
		genId: string,
		gameId: string,
		itemId: string,
		targetId: string,
		position: 'before' | 'after'
	): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		if (reorderItem(game.checklist, itemId, targetId, position)) this.save();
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
			const entries = this.data.changelog.filter(
				(entry) => entry.auto && entry.itemId === item.id
			);
			if (entries.length > 0) {
				for (const entry of entries) entry.date = date;
			} else if (item.state === 'done') {
				// The item was completed without a matching journal line (typically an
				// imported checklist); adding a date should record the completion.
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
		}
		this.save();
	}

	private ensureCompletionEntries(): number {
		let changes = 0;
		for (const generation of this.data.generations) {
			for (const game of generation.games) {
				walkItems(game.checklist, (item) => {
					if (item.children.length > 0) return;
					if (item.state !== 'done' || !item.completedAt) return;
					const entries = this.data.changelog.filter(
						(entry) => entry.auto && entry.itemId === item.id
					);
					if (entries.length === 0) {
						this.data.changelog.push(
							createChangelogEntry({
								date: item.completedAt,
								text: `Completed ${item.label} in ${game.title}`,
								auto: true,
								itemId: item.id,
								gameId: game.id
							})
						);
						changes += 1;
					} else {
						for (const entry of entries) {
							if (entry.date !== item.completedAt) {
								entry.date = item.completedAt;
								changes += 1;
							}
						}
					}
				});
			}
		}
		return changes;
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

	// ------------------------------------------------------------ oak tracker

	enableOak(genId: string, sections: Array<{ name: string }>): void {
		const generation = this.getGeneration(genId);
		if (!generation || generation.oak) return;
		generation.oak = {
			sections: sections.map((section) => ({
				id: uid(),
				name: section.name.trim() || 'Section',
				entries: []
			}))
		};
		this.save();
	}

	disableOak(genId: string): void {
		const generation = this.getGeneration(genId);
		if (!generation?.oak) return;
		const sectionIds = new Set(generation.oak.sections.map((section) => section.id));
		this.data.changelog = this.data.changelog.filter(
			(entry) => !(entry.oakSectionId && sectionIds.has(entry.oakSectionId))
		);
		delete generation.oak;
		this.save();
	}

	addOakSection(genId: string, name: string): OakSection | null {
		const generation = this.getGeneration(genId);
		if (!generation?.oak) return null;
		const section: OakSection = {
			id: uid(),
			name: name.trim() || 'New section',
			entries: []
		};
		generation.oak.sections.push(section);
		this.save();
		return section;
	}

	renameOakSection(genId: string, sectionId: string, name: string): void {
		const section = this.getOakSection(genId, sectionId);
		if (!section) return;
		section.name = name.trim() || section.name;
		this.save();
	}

	deleteOakSection(genId: string, sectionId: string): void {
		const generation = this.getGeneration(genId);
		if (!generation?.oak) return;
		generation.oak.sections = generation.oak.sections.filter(
			(section) => section.id !== sectionId
		);
		this.data.changelog = this.data.changelog.filter(
			(entry) => !(entry.auto && entry.oakSectionId === sectionId)
		);
		this.save();
	}

	moveOakSection(genId: string, sectionId: string, direction: -1 | 1): void {
		const generation = this.getGeneration(genId);
		if (!generation?.oak) return;
		const index = generation.oak.sections.findIndex((section) => section.id === sectionId);
		if (index === -1) return;
		generation.oak.sections = moveEntry(generation.oak.sections, index, direction);
		this.save();
	}

	// ------------------------------------------------------- unown dex tracker

	enableUnownDex(genId: string): void {
		const generation = this.getGeneration(genId);
		if (!generation || generation.unown) return;
		// Unown stages are independent of the Oak sections; start with one
		// editable stage and let the user build their own list.
		generation.unown = {
			sections: [{ id: uid(), name: 'Stage 1', entries: [] }]
		};
		this.save();
	}

	disableUnownDex(genId: string): void {
		const generation = this.getGeneration(genId);
		const dex = generation?.unown;
		if (!generation || !dex) return;
		const sectionIds = new Set(dex.sections.map((section) => section.id));
		this.data.changelog = this.data.changelog.filter(
			(entry) => !(entry.unownSectionId && sectionIds.has(entry.unownSectionId))
		);
		delete generation.unown;
		this.save();
	}

	addUnownSection(genId: string, name: string): UnownSection | null {
		const dex = this.getGeneration(genId)?.unown;
		if (!dex) return null;
		const section: UnownSection = {
			id: uid(),
			name: name.trim() || 'New stage',
			entries: []
		};
		dex.sections.push(section);
		this.save();
		return section;
	}

	renameUnownSection(genId: string, sectionId: string, name: string): void {
		const section = this.getUnownSection(genId, sectionId);
		if (!section) return;
		section.name = name.trim() || section.name;
		this.save();
	}

	moveUnownSection(genId: string, sectionId: string, direction: -1 | 1): void {
		const dex = this.getGeneration(genId)?.unown;
		if (!dex) return;
		const index = dex.sections.findIndex((section) => section.id === sectionId);
		if (index === -1) return;
		dex.sections = moveEntry(dex.sections, index, direction);
		this.save();
	}

	deleteUnownSection(genId: string, sectionId: string): void {
		const dex = this.getGeneration(genId)?.unown;
		if (!dex) return;
		dex.sections = dex.sections.filter((section) => section.id !== sectionId);
		this.data.changelog = this.data.changelog.filter(
			(entry) => !(entry.auto && entry.unownSectionId === sectionId)
		);
		this.save();
	}

	addUnownEntries(
		genId: string,
		sectionId: string,
		formIds: string[]
	): { added: number; skipped: number } {
		const generation = this.getGeneration(genId);
		const dex = generation?.unown;
		const section = this.getUnownSection(genId, sectionId);
		if (!generation || !dex || !section) return { added: 0, skipped: formIds.length };

		const seen = unownTrackedForms(dex);
		let added = 0;
		let skipped = 0;
		for (const formId of formIds) {
			if (!isUnownFormId(formId) || seen.has(formId)) {
				skipped += 1;
				continue;
			}
			seen.add(formId);
			section.entries.push({ id: uid(), form: formId, caught: false });
			added += 1;
		}

		if (added > 0) {
			this.refreshUnownSectionCompletion(generation, section);
			this.save();
		}
		return { added, skipped };
	}

	setUnownEntryCaught(
		genId: string,
		sectionId: string,
		entryId: string,
		caught: boolean
	): void {
		const generation = this.getGeneration(genId);
		const section = this.getUnownSection(genId, sectionId);
		const entry = section?.entries.find((candidate) => candidate.id === entryId);
		if (!generation || !section || !entry || entry.caught === caught) return;
		entry.caught = caught;
		this.refreshUnownSectionCompletion(generation, section);
		this.save();
	}

	deleteUnownEntry(genId: string, sectionId: string, entryId: string): void {
		this.deleteUnownEntries(genId, sectionId, [entryId]);
	}

	deleteUnownEntries(genId: string, sectionId: string, entryIds: string[]): void {
		const generation = this.getGeneration(genId);
		const section = this.getUnownSection(genId, sectionId);
		if (!generation || !section || entryIds.length === 0) return;
		const ids = new Set(entryIds);
		section.entries = section.entries.filter((entry) => !ids.has(entry.id));
		this.refreshUnownSectionCompletion(generation, section);
		this.save();
	}

	addOakEntries(
		genId: string,
		sectionId: string,
		entries: Array<{ dex: number; name: string; gameIds?: string[] }>
	): { added: number; skipped: number } {
		const generation = this.getGeneration(genId);
		const section = this.getOakSection(genId, sectionId);
		if (!generation?.oak || !section) return { added: 0, skipped: entries.length };

		const seen = new Set<string>();
		for (const existingSection of generation.oak.sections) {
			for (const existingEntry of existingSection.entries) {
				seen.add(oakEntryKey(existingEntry));
			}
		}
		let added = 0;
		let skipped = 0;

		for (const entry of entries) {
			const name = entry.name.trim();
			const dex = Number.isFinite(entry.dex) && entry.dex > 0 ? Math.round(entry.dex) : 0;
			if (!name) {
				skipped += 1;
				continue;
			}
			const key = oakEntryKey({ dex, name });
			if (seen.has(key)) {
				skipped += 1;
				continue;
			}
			seen.add(key);
			section.entries.push({
				id: uid(),
				dex,
				name,
				status: 'todo',
				gameIds: entry.gameIds ? [...new Set(entry.gameIds)] : []
			});
			added += 1;
		}

		if (added > 0) {
			this.refreshOakSectionCompletion(generation, section);
			this.save();
		}
		return { added, skipped };
	}

	setOakEntryStatus(genId: string, sectionId: string, entryId: string, status: OakStatus): void {
		const generation = this.getGeneration(genId);
		const section = this.getOakSection(genId, sectionId);
		const entry = section?.entries.find((candidate) => candidate.id === entryId);
		if (!generation || !section || !entry || entry.status === status) return;
		entry.status = status;
		this.refreshOakSectionCompletion(generation, section);
		this.save();
	}

	setOakEntryGames(
		genId: string,
		sectionId: string,
		entryId: string,
		gameIds: string[]
	): void {
		const entry = this.getOakEntry(genId, sectionId, entryId);
		if (!entry) return;
		entry.gameIds = [...new Set(gameIds)];
		this.save();
	}

	addOakEntriesGame(
		genId: string,
		sectionId: string,
		entryIds: string[],
		gameId: string
	): void {
		const section = this.getOakSection(genId, sectionId);
		if (!section || entryIds.length === 0) return;
		const ids = new Set(entryIds);
		for (const entry of section.entries) {
			if (!ids.has(entry.id)) continue;
			const current = new Set(entry.gameIds ?? []);
			current.add(gameId);
			entry.gameIds = [...current];
		}
		this.save();
	}

	clearOakEntriesGames(genId: string, sectionId: string, entryIds: string[]): void {
		const section = this.getOakSection(genId, sectionId);
		if (!section || entryIds.length === 0) return;
		const ids = new Set(entryIds);
		for (const entry of section.entries) {
			if (ids.has(entry.id)) entry.gameIds = [];
		}
		this.save();
	}

	deleteOakEntry(genId: string, sectionId: string, entryId: string): void {
		this.deleteOakEntries(genId, sectionId, [entryId]);
	}

	deleteOakEntries(genId: string, sectionId: string, entryIds: string[]): void {
		const generation = this.getGeneration(genId);
		const section = this.getOakSection(genId, sectionId);
		if (!generation || !section || entryIds.length === 0) return;
		const ids = new Set(entryIds);
		section.entries = section.entries.filter((entry) => !ids.has(entry.id));
		this.refreshOakSectionCompletion(generation, section);
		this.save();
	}

	private getOakSection(genId: string, sectionId: string): OakSection | undefined {
		return this.getGeneration(genId)?.oak?.sections.find(
			(section) => section.id === sectionId
		);
	}

	private getOakEntry(genId: string, sectionId: string, entryId: string): OakEntry | undefined {
		return this.getOakSection(genId, sectionId)?.entries.find((entry) => entry.id === entryId);
	}

	private getUnownSection(genId: string, sectionId: string): UnownSection | undefined {
		return this.getGeneration(genId)?.unown?.sections.find(
			(section) => section.id === sectionId
		);
	}

	private refreshUnownSectionCompletion(generation: Generation, section: UnownSection): void {
		const existing = this.data.changelog.filter(
			(entry) => entry.auto && entry.unownSectionId === section.id
		);
		const complete = isUnownSectionComplete(section);

		if (complete && existing.length === 0) {
			this.data.changelog.push(
				createChangelogEntry({
					date: todayISO(),
					text: `Completed ${section.name} of the Unown Dex in ${generation.name}`,
					auto: true,
					generationId: generation.id,
					unownSectionId: section.id
				})
			);
		} else if (!complete && existing.length > 0) {
			this.data.changelog = this.data.changelog.filter(
				(entry) => !(entry.auto && entry.unownSectionId === section.id)
			);
		}
	}

	private refreshOakSectionCompletion(generation: Generation, section: OakSection): void {
		const existing = this.data.changelog.filter(
			(entry) => entry.auto && entry.oakSectionId === section.id
		);
		const complete = isSectionComplete(section);

		if (complete && existing.length === 0) {
			this.data.changelog.push(
				createChangelogEntry({
					date: todayISO(),
					text: `Completed ${section.name} of the Professor Oak Challenge in ${generation.name}`,
					auto: true,
					generationId: generation.id,
					oakSectionId: section.id
				})
			);
		} else if (!complete && existing.length > 0) {
			this.data.changelog = this.data.changelog.filter(
				(entry) => !(entry.auto && entry.oakSectionId === section.id)
			);
		}
	}

	// --------------------------------------------------------------- memories

	addMemories(genId: string, gameId: string, memories: Memory[]): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		game.memories.push(...memories);
		this.save();
	}

	updateMemory(
		genId: string,
		gameId: string,
		memoryId: string,
		patch: Partial<Pick<Memory, 'caption' | 'date'>>
	): void {
		const game = this.getGame(genId, gameId);
		const memory = game?.memories.find((candidate) => candidate.id === memoryId);
		if (!memory) return;
		Object.assign(memory, patch);
		this.save();
	}

	deleteMemory(genId: string, gameId: string, memoryId: string): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		game.memories = game.memories.filter((memory) => memory.id !== memoryId);
		this.save();
		void deleteImages([memoryId]);
	}

	moveMemory(genId: string, gameId: string, memoryId: string, direction: -1 | 1): void {
		const game = this.getGame(genId, gameId);
		if (!game) return;
		const index = game.memories.findIndex((memory) => memory.id === memoryId);
		if (index === -1) return;
		game.memories = moveEntry(game.memories, index, direction);
		this.save();
	}

	/** Re-encodes stored images at a smaller size; updates memory size metadata. */
	async optimizeImages(): Promise<OptimizeResult> {
		const result = await optimizeMedia(this.data);
		for (const generation of this.data.generations) {
			for (const game of generation.games) {
				for (const memory of game.memories) {
					const size = result.sizes[memory.id];
					if (typeof size === 'number') memory.sizeBytes = size;
				}
			}
		}
		this.save();
		return result;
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
			this.flushDoc();
			return { ok: true };
		} catch (error) {
			return {
				ok: false,
				error: error instanceof Error ? error.message : 'Could not read that file.'
			};
		}
	}

	/** Restores tracker data and memory/icon images from a backup file. */
	async importBackupJSON(raw: string, media?: BackupMediaEntry[]): Promise<ImportResult> {
		const result = this.importJSON(raw);
		if (!result.ok) return result;
		try {
			if (media !== undefined) {
				const restored = await applyBackupMedia(media, this.data);
				return {
					ok: true,
					restoredImages: restored.restored,
					expectedImages: restored.expected,
					volatileImages: restored.volatile
				};
			}
			const restored = await importBackupMedia(raw, this.data);
			if (restored === null) return { ok: true, restoredImages: null };
			return {
				ok: true,
				restoredImages: restored.restored,
				expectedImages: restored.expected,
				volatileImages: restored.volatile
			};
		} catch (error) {
			console.error('Could not restore backup images', error);
			return { ok: true, restoredImages: null, mediaError: true };
		}
	}

	async loadExample(): Promise<void> {
		const example = exampleData();
		await addExampleImages(example, EXAMPLE_ART);
		this.data.generations = this.data.generations.filter(
			(generation) =>
				!isExampleId(generation.id) && !EXAMPLE_GENERATION_NAMES.includes(generation.name)
		);
		this.data.generations.push(...example.generations);
		this.data.changelog = [
			...this.data.changelog.filter((entry) => !isExampleId(entry.id)),
			...example.changelog
		];
		this.data.teams = [
			...this.data.teams.filter((team) => !isExampleId(team.id)),
			...example.teams
		];
		if (!this.data.rules.trim()) this.data.rules = example.rules;
		this.data.generations.sort((a, b) => a.number - b.number);
		this.save();
	}

	async resetAll(): Promise<void> {
		this.cancelDocFlush();
		this.docDirty = false;
		this.pendingWorkerData = null;
		this.updatesInFlight = 0;
		this.data = emptyData();
		this.docUpdatedAt = Date.now();
		try {
			localStorage.removeItem(STORAGE_KEY);
			localStorage.removeItem(DATA_UPDATED_KEY);
			localStorage.removeItem(LAST_EXPORT_KEY);
		} catch {
			/* ignore */
		}
		this.lastExportedAt = null;
		await this.documents.reset(emptyData(), this.docUpdatedAt);
		this.notifyLocalDoc();
		await clearImages();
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
