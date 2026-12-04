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

export interface Memory {
	id: string;
	caption: string;
	/** ISO date (YYYY-MM-DD) the moment happened. */
	date: string;
	/** ISO timestamp when the image was attached. */
	createdAt: string;
	mimeType: string;
	width?: number;
	height?: number;
	/** Bytes of the stored (resized) image. */
	sizeBytes?: number;
}

export interface GameIcon {
	/** "url" points at an external image; "media" is an IndexedDB image key. */
	kind: 'url' | 'media';
	value: string;
}

export type OakStatus = 'todo' | 'caught' | 'evolve';

export interface OakEntry {
	id: string;
	/** National dex number; 0 for custom entries (placeholder icon). */
	dex: number;
	name: string;
	status: OakStatus;
	/** Games of this generation where it can be caught; empty = Any game. */
	gameIds?: string[];
}

export interface OakSection {
	id: string;
	name: string;
	/** Guide order; paste preserves it. */
	entries: OakEntry[];
}

/** One Unown letter (`a`–`z`) or punctuation form (`exclamation`, `question`). */
export interface UnownEntry {
	id: string;
	form: string;
	caught: boolean;
}

export interface UnownSection {
	id: string;
	name: string;
	entries: UnownEntry[];
}

export interface UnownDex {
	sections: UnownSection[];
}

export interface OakChallenge {
	sections: OakSection[];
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
	/** Photos/screenshots kept in this browser's IndexedDB. */
	memories: Memory[];
	/** Custom card/header icon; absent means derive a sprite from the title. */
	icon?: GameIcon;
}

export interface Generation {
	id: string;
	number: number;
	name: string;
	/** ISO date (YYYY-MM-DD) when this generation was started. */
	startDate?: string;
	/** ISO date (YYYY-MM-DD) when it was finished; absent while ongoing. */
	endDate?: string;
	hardware: string[];
	notes: string[];
	references: Reference[];
	games: Game[];
	/** Professor Oak Challenge tracker; absent when not enabled. */
	oak?: OakChallenge;
	/** Optional Unown form tracker with independently managed stages. */
	unown?: UnownDex;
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
	/** Oak section-completion entries link back to the generation's Oak page. */
	generationId?: string;
	oakSectionId?: string;
	/** Unown Dex stage-completion entries also link back to its stage. */
	unownSectionId?: string;
}

/**
 * Hidden Power's chosen type and base power. Both are optional because the
 * builder leaves them unset until the player picks them; power only applies in
 * Gens 2–5 (fixed at 60 from Gen 6).
 */
export interface HiddenPower {
	type?: string;
	power?: number;
}

/**
 * One Pokémon on a team. `dex`, `name` and `sprite` are denormalized from the
 * bundled team data so light views (lists, game cards) do not need the full
 * dataset; they are refreshed whenever a species is picked.
 */
export interface TeamSlot {
	/** Pokémon Showdown species id, including the forme (`rotomwash`). */
	speciesId: string;
	dex: number;
	name: string;
	/** Showdown sprite file name (`rotom-wash`). */
	sprite: string;
	ability?: string;
	item?: string;
	/** Up to four move ids. */
	moves: string[];
	/** Hidden Power type/power for this Pokémon (Gens 2–7 only). */
	hiddenPower?: HiddenPower;
}

/** A saved team of up to six Pokémon, built for one game generation. */
export interface Team {
	id: string;
	title: string;
	/** Game generation the team is built for (1–9). */
	generation: number;
	notes?: string;
	/** Always six entries; `null` is an empty slot. */
	slots: (TeamSlot | null)[];
	/** Games this team is assigned to (may be several). */
	gameIds: string[];
	/** ISO timestamps. */
	createdAt: string;
	updatedAt: string;
}

export interface AppData {
	schemaVersion: number;
	/** Markdown — the personal challenge definition rendered on /about. */
	rules: string;
	generations: Generation[];
	changelog: ChangelogEntry[];
	/** Optional team-builder data; independent of the tracking pages. */
	teams: Team[];
}

export const SCHEMA_VERSION = 5;
