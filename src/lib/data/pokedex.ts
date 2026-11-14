import type { PokedexEntry } from './pokedex-types';
import rawDex from './pokedex.json';

export type { PokedexEntry } from './pokedex-types';

export const POKEDEX = rawDex as PokedexEntry[];

const byName = new Map(POKEDEX.map((entry) => [entry.name.toLowerCase(), entry]));
const byDex = new Map(POKEDEX.map((entry) => [entry.dex, entry]));

/** Name search (prefix matches first) with an exact dex-number jump. */
export function searchPokedex(query: string, limit = 30): PokedexEntry[] {
	const trimmed = query.trim();
	if (!trimmed) return POKEDEX.slice(0, limit);

	const lower = trimmed.toLowerCase();
	if (/^\d+$/.test(trimmed)) {
		const exact = byDex.get(Number(trimmed));
		if (exact) return [exact];
	}

	const prefixMatches: PokedexEntry[] = [];
	const containsMatches: PokedexEntry[] = [];
	for (const entry of POKEDEX) {
		const name = entry.name.toLowerCase();
		if (name === lower) return [entry];
		if (name.startsWith(lower)) prefixMatches.push(entry);
		else if (name.includes(lower)) containsMatches.push(entry);
	}

	return [...prefixMatches, ...containsMatches].slice(0, limit);
}

/** Exact name (case-insensitive) or bare dex number; null when unknown. */
export function resolvePokemon(token: string): PokedexEntry | null {
	const trimmed = token.trim();
	if (!trimmed) return null;
	if (/^\d+$/.test(trimmed)) return byDex.get(Number(trimmed)) ?? null;
	return byName.get(trimmed.toLowerCase()) ?? null;
}

export function spriteUrl(dex: number): string {
	return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
}
