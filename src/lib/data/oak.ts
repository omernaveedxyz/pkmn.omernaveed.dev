import type { Game, OakChallenge, OakEntry, OakSection } from '../types';

export interface OakCounts {
	total: number;
	caught: number;
	evolve: number;
	todo: number;
}

export function emptyOakCounts(): OakCounts {
	return { total: 0, caught: 0, evolve: 0, todo: 0 };
}

function addInto(target: OakCounts, entry: OakEntry): void {
	target.total += 1;
	if (entry.status === 'caught') target.caught += 1;
	else if (entry.status === 'evolve') target.evolve += 1;
	else target.todo += 1;
}

export function oakSectionCounts(section: OakSection): OakCounts {
	const counts = emptyOakCounts();
	for (const entry of section.entries) addInto(counts, entry);
	return counts;
}

export function oakCounts(challenge: OakChallenge): OakCounts {
	const counts = emptyOakCounts();
	for (const section of challenge.sections) {
		for (const entry of section.entries) addInto(counts, entry);
	}
	return counts;
}

export function oakPercent(counts: OakCounts): number {
	if (counts.total === 0) return 0;
	return Math.round((counts.caught / counts.total) * 1000) / 10;
}

export interface OakGameSplitEntry {
	/** undefined = entries with no game assigned. */
	gameId?: string;
	counts: OakCounts;
}

export function oakGameSplit(challenge: OakChallenge): OakGameSplitEntry[] {
	const buckets = new Map<string, OakCounts>();
	for (const section of challenge.sections) {
		for (const entry of section.entries) {
			const gameIds = entry.gameIds ?? [];
			if (gameIds.length === 0) {
				const counts = buckets.get('') ?? emptyOakCounts();
				addInto(counts, entry);
				buckets.set('', counts);
			} else {
				for (const gameId of gameIds) {
					const counts = buckets.get(gameId) ?? emptyOakCounts();
					addInto(counts, entry);
					buckets.set(gameId, counts);
				}
			}
		}
	}
	return [...buckets.entries()].map(([gameId, counts]) => ({
		gameId: gameId || undefined,
		counts
	}));
}

export function isSectionComplete(section: OakSection): boolean {
	return section.entries.length > 0 && section.entries.every((entry) => entry.status === 'caught');
}

/** Duplicate key inside a section: dex number, or the custom name. */
export function oakEntryKey(entry: Pick<OakEntry, 'dex' | 'name'>): string {
	return entry.dex > 0 ? `dex:${entry.dex}` : `name:${entry.name.trim().toLowerCase()}`;
}

/** Every species/custom name already tracked anywhere in the generation. */
export function oakTrackedKeys(challenge: OakChallenge): Set<string> {
	const keys = new Set<string>();
	for (const section of challenge.sections) {
		for (const entry of section.entries) keys.add(oakEntryKey(entry));
	}
	return keys;
}

/** National dex order; custom entries (dex 0) go last, sorted by name. */
export function sortOakEntries(entries: OakEntry[]): OakEntry[] {
	return [...entries].sort((a, b) => {
		if (a.dex > 0 && b.dex > 0) return a.dex - b.dex;
		if (a.dex > 0) return -1;
		if (b.dex > 0) return 1;
		return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
	});
}

/** Traffic-light colour for Oak progress bars. */
export function oakProgressColor(percent: number): string {
	if (percent >= 100) return '#10b981';
	if (percent > 50) return '#eab308';
	return '#ef4444';
}

const BADGE_COUNTS: Record<number, number> = {
	1: 8,
	2: 16,
	3: 8,
	4: 8,
	5: 8,
	6: 8,
	7: 8,
	8: 8,
	9: 8
};

/** Editable starting point for a generation's tracker. */
export function oakTemplateSections(generationNumber: number): string[] {
	const badges = BADGE_COUNTS[generationNumber] ?? 8;
	return [
		...Array.from({ length: badges }, (_, index) => `Pre-Badge ${index + 1}`),
		'Pre-Elite Four',
		'Post-Game'
	];
}

/** "Pokémon Blue Version (JPN)" → "Blue (JPN)" for compact tile badges. */
export function shortGameLabel(title: string): string {
	return title
		.replace(/^Pokémon\s+/i, '')
		.replace(/\s+Version(?=\s|$)/i, '')
		.trim();
}

/** Games ordered alphabetically by their short display label. */
export function sortGamesByLabel(games: Game[]): Game[] {
	return [...games].sort((a, b) => {
		const labelA = shortGameLabel(a.title);
		const labelB = shortGameLabel(b.title);
		return (
			labelA.localeCompare(labelB, undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title)
		);
	});
}

/** Serebii Pokédex path for each generation's primary game pair. */
const SEREBII_PATHS: Record<number, string> = {
	1: 'pokedex',
	2: 'pokedex-gs',
	3: 'pokedex-rs',
	4: 'pokedex-dp',
	5: 'pokedex-bw',
	6: 'pokedex-xy',
	7: 'pokedex-sm',
	8: 'pokedex-swsh',
	9: 'pokedex-sv'
};

/** Generation-specific Serebii Pokédex page, or null for custom/unknown entries. */
export function serebiiPokedexUrl(dex: number, generationNumber: number): string | null {
	const path = SEREBII_PATHS[generationNumber];
	if (!path || !Number.isFinite(dex) || dex <= 0) return null;
	return `https://www.serebii.net/${path}/${String(Math.round(dex)).padStart(3, '0')}.shtml`;
}
