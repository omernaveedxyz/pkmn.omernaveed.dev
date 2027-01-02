import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	Reference,
	Team
} from '../types';
import { SCHEMA_VERSION } from '../types';
import { todayISO } from './dates';
import { uid } from './ids';

export function emptyData(): AppData {
	return { schemaVersion: SCHEMA_VERSION, rules: '', generations: [], changelog: [], teams: [] };
}

export function createGeneration(partial: Partial<Generation> = {}): Generation {
	return {
		id: uid(),
		number: 1,
		name: 'Generation 1',
		hardware: [],
		notes: [],
		references: [],
		games: [],
		...partial
	};
}

export function createGame(partial: Partial<Game> = {}): Game {
	return {
		id: uid(),
		order: 1,
		title: 'New Game',
		language: 'ENG',
		role: 'Traditional playthrough',
		goal: '',
		totalPlaytime: undefined,
		checklist: [],
		references: [],
		memories: [],
		...partial
	};
}

export function createItem(partial: Partial<ChecklistItem> = {}): ChecklistItem {
	return {
		id: uid(),
		label: 'New item',
		state: 'todo',
		children: [],
		...partial
	};
}

export function createReference(partial: Partial<Reference> = {}): Reference {
	return { id: uid(), label: 'New reference', url: '', ...partial };
}

export function createChangelogEntry(partial: Partial<ChangelogEntry> = {}): ChangelogEntry {
	return { id: uid(), date: todayISO(), text: '', ...partial };
}

export function createTeam(partial: Partial<Team> = {}): Team {
	const now = new Date().toISOString();
	return {
		id: uid(),
		title: 'New team',
		generation: 1,
		slots: Array.from({ length: 6 }, () => null),
		gameIds: [],
		createdAt: now,
		updatedAt: now,
		...partial
	};
}
