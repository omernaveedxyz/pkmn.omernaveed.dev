import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	GameIcon,
	HiddenPower,
	ItemState,
	Memory,
	OakChallenge,
	OakEntry,
	OakSection,
	OakStatus,
	Reference,
	Team,
	TeamSlot,
	UnownDex,
	UnownSection
} from '../types';
import { SCHEMA_VERSION } from '../types';
import { uid } from './ids';
import { isUnownFormId } from './unown';

/**
 * Defensively normalizes an untrusted AppData shape (imported file, edited JSON,
 * future schema versions). Unknown fields are dropped, missing fields get defaults.
 */
export function normalizeAppData(raw: unknown): AppData {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw new Error('That file does not look like a tracker backup.');
	}
	const obj = raw as Record<string, unknown>;
	if (!Array.isArray(obj.generations) && !Array.isArray(obj.changelog) && !('rules' in obj)) {
		throw new Error('That file does not look like a tracker backup.');
	}

	return {
		schemaVersion:
			typeof obj.schemaVersion === 'number' ? obj.schemaVersion : SCHEMA_VERSION,
		rules: typeof obj.rules === 'string' ? obj.rules : '',
		generations: Array.isArray(obj.generations)
			? obj.generations.map((entry) => normalizeGeneration(entry))
			: [],
		changelog: Array.isArray(obj.changelog)
			? obj.changelog.map((entry) => normalizeChangelogEntry(entry))
			: [],
		teams: Array.isArray(obj.teams) ? obj.teams.map((entry) => normalizeTeam(entry)) : []
	};
}

function normalizeGeneration(raw: unknown): Generation {
	const obj = isRecord(raw) ? raw : {};
	const oak = normalizeOak(obj.oak);
	const legacyUnown = isRecord(obj.oak) ? obj.oak.unown : undefined;
	return {
		id: str(obj.id) ?? uid(),
		number: num(obj.number) ?? 1,
		name: str(obj.name) ?? 'Generation',
		startDate: isoDate(obj.startDate),
		endDate: isoDate(obj.endDate),
		hardware: strArray(obj.hardware),
		notes: strArray(obj.notes),
		references: Array.isArray(obj.references) ? obj.references.map(normalizeReference) : [],
		games: Array.isArray(obj.games) ? obj.games.map((game) => normalizeGame(game)) : [],
		oak,
		unown: normalizeUnownDex(obj.unown) ?? normalizeUnownDex(legacyUnown)
	};
}

function normalizeGame(raw: unknown): Game {
	const obj = isRecord(raw) ? raw : {};
	const total = num(obj.totalPlaytime);
	return {
		id: str(obj.id) ?? uid(),
		order: num(obj.order) ?? 1,
		title: str(obj.title) ?? 'Game',
		language: str(obj.language) ?? 'ENG',
		role: str(obj.role) ?? 'Traditional playthrough',
		goal: str(obj.goal) ?? '',
		goalUrl: str(obj.goalUrl),
		totalPlaytime: total === null ? undefined : total,
		checklist: Array.isArray(obj.checklist) ? obj.checklist.map(normalizeItem) : [],
		references: Array.isArray(obj.references) ? obj.references.map(normalizeReference) : [],
		memories: Array.isArray(obj.memories) ? obj.memories.map(normalizeMemory) : [],
		icon: normalizeIcon(obj.icon)
	};
}

function normalizeItem(raw: unknown): ChecklistItem {
	const obj = isRecord(raw) ? raw : {};
	const playtime = num(obj.playtimeAtCompletion);
	return {
		id: str(obj.id) ?? uid(),
		label: str(obj.label) ?? 'Item',
		url: str(obj.url),
		note: str(obj.note),
		state: state(obj.state),
		completedAt: str(obj.completedAt),
		playtimeAtCompletion: playtime === null ? undefined : playtime,
		children: Array.isArray(obj.children) ? obj.children.map(normalizeItem) : []
	};
}

function normalizeReference(raw: unknown): Reference {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		label: str(obj.label) ?? 'Reference',
		url: str(obj.url) ?? '',
		note: str(obj.note)
	};
}

function normalizeMemory(raw: unknown): Memory {
	const obj = isRecord(raw) ? raw : {};
	const width = num(obj.width);
	const height = num(obj.height);
	const sizeBytes = num(obj.sizeBytes);
	return {
		id: str(obj.id) ?? uid(),
		caption: str(obj.caption) ?? '',
		date: str(obj.date) ?? new Date().toISOString().slice(0, 10),
		createdAt: str(obj.createdAt) ?? new Date().toISOString(),
		mimeType: str(obj.mimeType) ?? 'image/webp',
		width: width === null ? undefined : width,
		height: height === null ? undefined : height,
		sizeBytes: sizeBytes === null ? undefined : sizeBytes
	};
}

function normalizeIcon(raw: unknown): GameIcon | undefined {
	if (!isRecord(raw)) return undefined;
	const kind = raw.kind === 'url' || raw.kind === 'media' ? raw.kind : null;
	const value = str(raw.value);
	return kind && value ? { kind, value } : undefined;
}

function normalizeOak(raw: unknown): OakChallenge | undefined {
	if (!isRecord(raw)) return undefined;
	return {
		sections: Array.isArray(raw.sections) ? raw.sections.map(normalizeOakSection) : []
	};
}

function normalizeOakSection(raw: unknown): OakSection {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		name: str(obj.name) ?? 'Section',
		entries: Array.isArray(obj.entries)
			? obj.entries
					.filter(
						(entry) =>
							isRecord(entry) &&
							(typeof entry.name === 'string' || typeof entry.dex === 'number')
					)
					.map(normalizeOakEntry)
			: []
	};
}

function normalizeOakEntry(raw: unknown): OakEntry {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		dex: num(obj.dex) ?? 0,
		name: str(obj.name) ?? 'Unknown',
		status: oakStatus(obj.status),
		gameIds: normalizeOakGameIds(obj.gameIds, obj.gameId)
	};
}

function normalizeOakGameIds(rawIds: unknown, legacyGameId: unknown): string[] {
	const ids: string[] = [];
	if (Array.isArray(rawIds)) {
		for (const value of rawIds) {
			if (typeof value === 'string' && value && !ids.includes(value)) ids.push(value);
		}
	}
	if (ids.length === 0 && typeof legacyGameId === 'string' && legacyGameId) {
		ids.push(legacyGameId);
	}
	return ids;
}

function normalizeUnownDex(raw: unknown): UnownDex | undefined {
	if (!isRecord(raw)) return undefined;
	const seenForms = new Set<string>();
	return {
		sections: Array.isArray(raw.sections)
			? raw.sections.map((section) => normalizeUnownSection(section, seenForms))
			: []
	};
}

function normalizeUnownSection(raw: unknown, seenForms: Set<string>): UnownSection {
	const obj = isRecord(raw) ? raw : {};
	const entries = Array.isArray(obj.entries) ? obj.entries : [];
	return {
		id: str(obj.id) ?? uid(),
		name: str(obj.name) ?? 'Stage',
		entries: entries.flatMap((entry) => {
			if (!isRecord(entry)) return [];
			const form = str(entry.form);
			if (!form || !isUnownFormId(form) || seenForms.has(form)) return [];
			seenForms.add(form);
			return [{ id: str(entry.id) ?? uid(), form, caught: entry.caught === true }];
		})
	};
}

function normalizeTeam(raw: unknown): Team {
	const obj = isRecord(raw) ? raw : {};
	const now = new Date().toISOString();
	const generation = num(obj.generation);
	const slots = Array.isArray(obj.slots) ? obj.slots.slice(0, 6).map(normalizeTeamSlot) : [];
	while (slots.length < 6) slots.push(null);
	const gameIds: string[] = [];
	if (Array.isArray(obj.gameIds)) {
		for (const value of obj.gameIds) {
			if (typeof value === 'string' && value && !gameIds.includes(value)) gameIds.push(value);
		}
	}
	return {
		id: str(obj.id) ?? uid(),
		title: str(obj.title) ?? 'Untitled team',
		generation:
			generation === null ? 1 : Math.min(9, Math.max(1, Math.round(generation))),
		notes: str(obj.notes),
		slots,
		gameIds,
		createdAt: str(obj.createdAt) ?? now,
		updatedAt: str(obj.updatedAt) ?? now
	};
}

function normalizeTeamSlot(raw: unknown): TeamSlot | null {
	if (!isRecord(raw)) return null;
	const speciesId = str(raw.speciesId);
	if (!speciesId) return null;
	const moves: string[] = [];
	if (Array.isArray(raw.moves)) {
		for (const value of raw.moves) {
			if (typeof value === 'string' && value && !moves.includes(value)) moves.push(value);
			if (moves.length === 4) break;
		}
	}
	return {
		speciesId,
		dex: Math.max(0, Math.round(num(raw.dex) ?? 0)),
		name: str(raw.name) ?? speciesId,
		sprite: str(raw.sprite) ?? speciesId,
		ability: str(raw.ability),
		item: str(raw.item),
		moves,
		hiddenPower: normalizeHiddenPower(raw.hiddenPower)
	};
}

function normalizeHiddenPower(raw: unknown): HiddenPower | undefined {
	if (!isRecord(raw)) return undefined;
	const type = str(raw.type);
	const power = num(raw.power);
	if (!type && power === null) return undefined;
	const hiddenPower: HiddenPower = {};
	if (type) hiddenPower.type = type;
	if (power !== null) hiddenPower.power = power;
	return hiddenPower;
}

function normalizeChangelogEntry(raw: unknown): ChangelogEntry {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		date: str(obj.date) ?? new Date().toISOString().slice(0, 10),
		text: str(obj.text) ?? '',
		auto: obj.auto === true,
		itemId: str(obj.itemId),
		gameId: str(obj.gameId),
		generationId: str(obj.generationId),
		oakSectionId: str(obj.oakSectionId),
		unownSectionId: str(obj.unownSectionId)
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

function isoDate(value: unknown): string | undefined {
	const text = str(value);
	return text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
}

function num(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function strArray(value: unknown): string[] {
	return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function state(value: unknown): ItemState {
	return value === 'done' || value === 'deferred' ? value : 'todo';
}

function oakStatus(value: unknown): OakStatus {
	return value === 'caught' || value === 'evolve' ? value : 'todo';
}
