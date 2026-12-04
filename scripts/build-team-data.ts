/**
 * Regenerates the compact team-builder dataset in `src/lib/data/team/`.
 *
 *   pnpm build:team-data
 *
 * The source is the Pokémon Showdown data layer (`@pkmn/dex` + `@pkmn/data`),
 * which already models per-generation types, base stats, abilities, learnsets,
 * items and type charts. Those packages stay dev-only — this
 * script flattens them into small JSON files the app imports at runtime.
 *
 * Availability follows Showdown's `isNonstandard` flag, so Gen 8/9 teams are
 * limited to what is obtainable in Sword/Shield and Scarlet/Violet (DLC
 * included), while earlier generations keep their full national dex.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dex } from '@pkmn/dex';
import { Generations } from '@pkmn/data';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'data', 'team');
const GENS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const gens = new Generations(Dex);

interface SpeciesSnapshot {
	types: string[];
	stats: number[];
	abilities: string[];
}

interface SpeciesEntry {
	id: string;
	name: string;
	dex: number;
	sprite: string;
	base?: string;
	forme?: string;
	gens: Record<number, SpeciesSnapshot>;
}

interface MoveOverride {
	name?: string;
	type?: string;
	category?: string;
	power?: number;
	accuracy?: number | boolean;
	pp?: number;
}

/** Showdown id: lowercase, alphanumerics only. */
function idOf(text: string): string {
	return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** Showdown's sprite file name (`Species#spriteid` in the client source). */
function spriteId(species: any): string {
	const baseId = idOf(species.baseSpecies);
	let id = baseId;
	if (species.id !== baseId) id += `-${idOf(species.forme)}`;
	if (id.endsWith('totem')) id = id.slice(0, -5);
	if (id === 'greninja-bond') id = 'greninja';
	if (id === 'rockruff-dusk') id = 'rockruff';
	if (id.endsWith('-')) id = id.slice(0, -1);
	return id;
}

function isTeamForm(species: any): boolean {
	return (
		species.exists &&
		species.num > 0 &&
		!species.isNonstandard &&
		!species.battleOnly &&
		!species.isMega &&
		!species.isPrimal &&
		!species.isTotem &&
		!species.isCosmeticForme
	);
}

function statsArray(species: any): number[] {
	const s = species.baseStats;
	return [s.hp, s.atk, s.def, s.spa, s.spd, s.spe];
}

function abilitiesArray(species: any, gen: number): string[] {
	// Abilities were introduced in Gen 3; Gen 1/2 sets have none to choose from.
	if (gen < 3) return [];
	const slots: string[] = [];
	for (const key of ['0', '1', 'H', 'S']) {
		const ability = species.abilities?.[key];
		if (ability) slots.push(ability);
	}
	return slots;
}

/** Types present in each generation's battle system. */
function typeList(gen: number): string[] {
	const types = [
		'Normal',
		'Fighting',
		'Flying',
		'Poison',
		'Ground',
		'Rock',
		'Bug',
		'Ghost',
		'Fire',
		'Water',
		'Grass',
		'Electric',
		'Psychic',
		'Ice',
		'Dragon'
	];
	if (gen >= 2) types.push('Dark', 'Steel');
	if (gen >= 6) types.push('Fairy');
	return types;
}

function typeChart(gen: number): Record<string, Record<string, number>> {
	const chart: Record<string, Record<string, number>> = {};
	for (const attacking of typeList(gen)) {
		const row: Record<string, number> = {};
		for (const defending of typeList(gen)) {
			// damageTaken: 0 normal, 1 weak (2x), 2 resist (0.5x), 3 immune (0x).
			const taken = (gens.get(gen).types.get(defending) as any)?.damageTaken?.[attacking];
			row[defending] = taken === 1 ? 2 : taken === 2 ? 0.5 : taken === 3 ? 0 : 1;
		}
		chart[attacking] = row;
	}
	return chart;
}

/** Availability mask for one generation's learnset table (bit 0 = Gen 1). */
function learnsetMask(tags: unknown[], gen: number): number {
	let legal = false;
	for (const tag of tags) {
		const match = /^(\d+)/.exec(String(tag));
		if (match && Number(match[1]) <= gen) {
			legal = true;
			break;
		}
	}
	return legal ? 1 << (gen - 1) : 0;
}

function hasOwnLearnset(dex: any, id: string): boolean {
	return Boolean(dex.data.Learnsets?.[id]?.learnset);
}

/**
 * The next species whose learnset contributes to this species, mirroring
 * Showdown's `DexSpecies.learnsetParent`:
 *
 * - a forme without its own learnset inherits from `changesFrom`/`baseSpecies`
 *   (G-Max, Arceus and friends);
 * - otherwise a pre-evolution's moves carry over (Sunflora inheriting Synthesis
 *   from Sunkern), ignoring prevos introduced after this generation;
 * - formes that are freely switchable inherit from `changesFrom` (Rotom, …).
 */
function learnsetParent(dex: any, species: any, gen: number): any | null {
	if (!hasOwnLearnset(dex, species.id) && species.forme) {
		const fallback = species.changesFrom || species.baseSpecies;
		return fallback && fallback !== species.name ? dex.species.get(fallback) : null;
	}
	if (species.prevo) {
		const prevo = dex.species.get(species.prevo);
		// Old-gens data keeps future prevos (e.g. Gen 3 babies); a past-gen move
		// set stays valid for prevos already available in this generation.
		if (prevo.gen > Math.max(2, gen)) return null;
		return prevo.exists ? prevo : null;
	}
	if (species.changesFrom && species.baseSpecies !== 'Kyurem') {
		return dex.species.get(species.changesFrom);
	}
	// Event formes like Cap Pikachu can use egg moves from the base evolution.
	if (species.baseSpecies && dex.species.get(species.baseSpecies).prevo) {
		let baseEvo = dex.species.get(species.baseSpecies);
		while (baseEvo.prevo) baseEvo = dex.species.get(baseEvo.prevo);
		return baseEvo;
	}
	return null;
}

/** Every learnset table that makes up a species' movepool in one generation. */
async function learnsetTables(gen: number, speciesId: string): Promise<any[]> {
	const dex = Dex.forGen(gen);
	const tables: any[] = [];
	const seen = new Set<string>();
	let current: any = dex.species.get(speciesId);
	while (current?.exists && !seen.has(current.id)) {
		seen.add(current.id);
		let learnset: any;
		try {
			learnset = await gens.get(gen).learnsets.get(current.name);
		} catch {
			learnset = undefined;
		}
		if (learnset?.learnset) {
			tables.push(learnset.learnset);
			current = learnsetParent(dex, current, gen);
			continue;
		}
		// Formes without their own learnset borrow the base species' table.
		const fallback = current.changesFrom || current.baseSpecies;
		current =
			fallback && fallback !== current.name
				? dex.species.get(fallback)
				: learnsetParent(dex, current, gen);
	}
	return tables;
}

/** Move properties at a given generation (base plus overrides up to that gen). */
function resolveMove(known: any, gen: number): any {
	const value: any = { ...known };
	delete value.changes;
	for (let g = 1; g <= gen; g += 1) {
		Object.assign(value, known.changes?.[g] ?? {});
	}
	return value;
}

async function build(): Promise<void> {
	const speciesById = new Map<string, SpeciesEntry>();
	const learnsets: Record<string, [string, number][]> = {};
	const moves: Record<string, any> = {};
	const moveLists: Record<number, string[]> = {};
	const items: Record<string, string> = {};
	const itemLists: Record<number, string[]> = {};
	const types: {
		gens: Record<number, string[]>;
		charts: Record<number, Record<string, Record<string, number>>>;
	} = { gens: {}, charts: {} };

	for (const gen of GENS) {
		const dex = Dex.forGen(gen);

		// ---- species snapshots (gen-accurate stats/types/abilities)
		for (const species of dex.species.all()) {
			if (!isTeamForm(species)) continue;
			let entry = speciesById.get(species.id);
			if (!entry) {
				entry = {
					id: species.id,
					name: species.name,
					dex: species.num,
					sprite: spriteId(species),
					base: species.forme ? species.baseSpecies : undefined,
					forme: species.forme || undefined,
					gens: {}
				};
				speciesById.set(species.id, entry);
			}
			entry.gens[gen] = {
				types: [...species.types],
				stats: statsArray(species),
				abilities: abilitiesArray(species, gen)
			};
		}

		// ---- moves: gen-scoped stats, deduplicated with per-gen overrides
		const moveIds = new Set<string>();
		for (const move of dex.moves.all()) {
			if (!move.exists || move.isNonstandard) continue;
			// Hidden Power's per-type variants all share one id; the app models it
			// as a single move, so skip the variants and keep the base entry.
			if (move.name !== 'Hidden Power' && move.name.startsWith('Hidden Power ')) continue;
			moveIds.add(move.id);
			const current: Record<string, unknown> = {
				name: move.name,
				type: move.type,
				category: move.category,
				power: move.basePower,
				accuracy: move.accuracy,
				pp: move.pp
			};
			const known = moves[move.id];
			if (!known) {
				moves[move.id] = { gen: move.gen, ...current, changes: {} };
				continue;
			}
			const previous = resolveMove(known, gen - 1);
			const changes: Record<string, unknown> = {};
			for (const key of Object.keys(current)) {
				if (previous[key] !== current[key]) changes[key] = current[key];
			}
			if (Object.keys(changes).length > 0) {
				known.changes[gen] = changes as MoveOverride;
			}
		}
		moveLists[gen] = [...moveIds];

		// ---- items available as held items in this generation (none in Gen 1)
		itemLists[gen] = [];
		if (gen >= 2) {
			for (const item of dex.items.all()) {
				if (!item.exists || item.isNonstandard || item.num <= 0) continue;
				itemLists[gen].push(item.id);
				items[item.id] = item.name;
			}
		}

		// ---- type chart
		types.gens[gen] = typeList(gen);
		types.charts[gen] = typeChart(gen);
	}

	// ---- learnsets: per species, [moveId, genMask] pairs. Each generation's
	// learnset table is consulted because Gen 1/2 keep their own tag data;
	// later generations share one cumulative table (transfers included). Moves
	// inherited from pre-evolutions and parent formes are merged in, matching
	// Showdown's `getFullLearnset`.
	for (const species of speciesById.values()) {
		const gensForSpecies = Object.keys(species.gens)
			.map(Number)
			.sort((a, b) => a - b);
		const masks = new Map<string, number>();
		for (const gen of gensForSpecies) {
			for (const table of await learnsetTables(gen, species.id)) {
				for (const [moveId, tags] of Object.entries(table)) {
					if (!Array.isArray(tags) || tags.length === 0) continue;
					const mask = learnsetMask(tags, gen);
					if (mask === 0) continue;
					masks.set(moveId, (masks.get(moveId) ?? 0) | mask);
				}
			}
		}
		learnsets[species.id] = [...masks.entries()].map(([moveId, mask]) => [moveId, mask]);
	}

	mkdirSync(OUT, { recursive: true });
	const write = (file: string, value: unknown): string => {
		const json = JSON.stringify(value);
		writeFileSync(join(OUT, file), json);
		return `${file} (${(json.length / 1024).toFixed(1)} KB)`;
	};

	const species = [...speciesById.values()].sort((a, b) => a.dex - b.dex || a.name.localeCompare(b.name));
	const report = [
		write('species.json', species),
		write('learnsets.json', learnsets),
		write('moves.json', { moves, lists: moveLists }),
		write('items.json', { items, lists: itemLists }),
		write('types.json', types)
	];
	console.log(`Wrote ${report.join('\n      ')}`);
}

await build();
