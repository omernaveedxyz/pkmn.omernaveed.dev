export type ItemState = 'todo' | 'done' | 'deferred';

export interface ChecklistItem {
	id: string;
	label: string;
	/** Optional inline link shown next to the item (guide, video, etc.). */
	url?: string;
	/** Optional free-form detail. */
	note?: string;
	state: ItemState;
	/** ISO date (YYYY-MM-DD) when the item was completed. */
	completedAt?: string;
	/** Cumulative playtime (minutes) at the moment of completion. */
	playtimeAtCompletion?: number;
	children: ChecklistItem[];
}

export interface Reference {
	id: string;
	label: string;
	/** Any link: web page, YouTube video, Google Drive file, archive.org, … */
	url: string;
	note?: string;
}

export interface Game {
	id: string;
	/** Position within the generation (1.1, 1.2, …). */
	order: number;
	title: string;
	/** Free-form tag, e.g. "ENG", "JPN". */
	language: string;
	/** Free-form designation, e.g. "Professor Oak Co-Op (main)", "Nuzlocke", "Traditional playthrough". */
	role: string;
	goal: string;
	goalUrl?: string;
	/** Manual playtime total in minutes (overrides milestone-derived totals). */
	totalPlaytime?: number;
	checklist: ChecklistItem[];
	references: Reference[];
}

export interface Generation {
	id: string;
	number: number;
	name: string;
	hardware: string[];
	notes: string[];
	references: Reference[];
	games: Game[];
}

export interface ChangelogEntry {
	id: string;
	/** ISO date (YYYY-MM-DD). */
	date: string;
	text: string;
	/** Generated from an item completion (removed when the item is un-completed). */
	auto?: boolean;
	itemId?: string;
	gameId?: string;
}

export interface AppData {
	schemaVersion: number;
	/** Markdown — the personal challenge definition rendered on /about. */
	rules: string;
	generations: Generation[];
	changelog: ChangelogEntry[];
}

export const SCHEMA_VERSION = 1;
