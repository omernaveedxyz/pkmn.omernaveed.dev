import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	GameIcon,
	ItemState,
	Memory,
	Reference
} from '../types';
import { SCHEMA_VERSION } from '../types';
import { uid } from './ids';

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
			: []
	};
}

function normalizeGeneration(raw: unknown): Generation {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		number: num(obj.number) ?? 1,
		name: str(obj.name) ?? 'Generation',
		startDate: isoDate(obj.startDate),
		endDate: isoDate(obj.endDate),
		hardware: strArray(obj.hardware),
		notes: strArray(obj.notes),
		references: Array.isArray(obj.references) ? obj.references.map(normalizeReference) : [],
		games: Array.isArray(obj.games) ? obj.games.map((game) => normalizeGame(game)) : []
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

function normalizeChangelogEntry(raw: unknown): ChangelogEntry {
	const obj = isRecord(raw) ? raw : {};
	return {
		id: str(obj.id) ?? uid(),
		date: str(obj.date) ?? new Date().toISOString().slice(0, 10),
		text: str(obj.text) ?? '',
		auto: obj.auto === true,
		itemId: str(obj.itemId),
		gameId: str(obj.gameId)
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
