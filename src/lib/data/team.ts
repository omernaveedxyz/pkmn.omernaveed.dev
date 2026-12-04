import type { HiddenPower, TeamSlot } from '../types';
import rawSpecies from './team/species.json';
import rawLearnsets from './team/learnsets.json';
import rawMoves from './team/moves.json';
import rawItems from './team/items.json';
import rawTypes from './team/types.json';

/**
 * Bundled, generation-accurate team-builder data. Generated from the Pokémon
 * Showdown data layer by `scripts/build-team-data.ts`; see that file for the
 * schema and the availability rules.
 */
export interface TeamSpeciesSnapshot {
	types: string[];
	/** [hp, atk, def, spa, spd, spe] */
	stats: number[];
	abilities: string[];
}

export interface TeamSpecies {
	id: string;
	name: string;
	dex: number;
	/** Showdown sprite file name (`rotom-wash`). */
	sprite: string;
	/** Base species name for formes. */
	base?: string;
	forme?: string;
	gens: Record<string, TeamSpeciesSnapshot>;
}

export interface TeamMove {
	id: string;
	name: string;
	type: string;
	category: string;
	power: number;
	accuracy: number | boolean;
	pp: number;
}

interface MoveOverride {
	name?: string;
	type?: string;
	category?: string;
	power?: number;
	accuracy?: number | boolean;
	pp?: number;
}

interface RawMove extends Required<MoveOverride> {
	gen: number;
	changes: Record<string, MoveOverride>;
}

interface RawItems {
	items: Record<string, string>;
	lists: Record<string, string[]>;
}

interface RawTypes {
	gens: Record<string, string[]>;
	charts: Record<string, Record<string, Record<string, number>>>;
}

const SPECIES = rawSpecies as unknown as TeamSpecies[];
const LEARNSETS = rawLearnsets as unknown as Record<string, [string, number][]>;
const MOVES = rawMoves as unknown as { moves: Record<string, RawMove>; lists: Record<string, string[]> };
const ITEMS = rawItems as unknown as RawItems;
const TYPES = rawTypes as unknown as RawTypes;

const speciesById = new Map(SPECIES.map((species) => [species.id, species]));
const poolCache = new Map<number, TeamSpecies[]>();
const moveSetCache = new Map<number, Set<string>>();
const legalMoveCache = new Map<string, TeamMove[]>();
const allMoveCache = new Map<number, TeamMove[]>();
const itemCache = new Map<number, { id: string; name: string }[]>();
const learnsetCache = new Map<string, Map<string, number>>();
const hiddenPowerTypeCache = new Map<number, string[]>();

export function allTeamSpecies(): TeamSpecies[] {
	return SPECIES;
}

export function findTeamSpecies(id: string): TeamSpecies | undefined {
	return speciesById.get(id);
}

/** Species available in a generation's games (DLC included for Gen 8/9). */
export function speciesPool(generation: number): TeamSpecies[] {
	let pool = poolCache.get(generation);
	if (!pool) {
		pool = SPECIES.filter((species) => Boolean(species.gens[generation]));
		poolCache.set(generation, pool);
	}
	return pool;
}

export function findSpeciesForGeneration(
	generation: number,
	id: string
): TeamSpecies | undefined {
	const species = speciesById.get(id);
	return species?.gens[generation] ? species : undefined;
}

export function speciesSnapshot(
	generation: number,
	id: string
): TeamSpeciesSnapshot | undefined {
	return speciesById.get(id)?.gens[generation];
}

/** Search within a generation's pool: exact name first, then prefix, then contains. */
export function searchTeamSpecies(
	generation: number,
	query: string,
	limit = 40
): TeamSpecies[] {
	const pool = speciesPool(generation);
	const trimmed = query.trim();
	if (!trimmed) return pool.slice(0, limit);
	const lower = trimmed.toLowerCase();
	if (/^\d+$/.test(trimmed)) {
		const matches = pool.filter((species) => species.dex === Number(trimmed));
		if (matches.length > 0) return matches.slice(0, limit);
	}
	const exact: TeamSpecies[] = [];
	const prefix: TeamSpecies[] = [];
	const contains: TeamSpecies[] = [];
	for (const species of pool) {
		const name = species.name.toLowerCase();
		if (name === lower) exact.push(species);
		else if (name.startsWith(lower)) prefix.push(species);
		else if (name.includes(lower)) contains.push(species);
	}
	return [...exact, ...prefix, ...contains].slice(0, limit);
}

function moveSet(generation: number): Set<string> {
	let set = moveSetCache.get(generation);
	if (!set) {
		set = new Set(MOVES.lists[generation] ?? []);
		moveSetCache.set(generation, set);
	}
	return set;
}

export function getMove(generation: number, id: string): TeamMove | null {
	const raw = MOVES.moves[id];
	if (!raw) return null;
	const value: TeamMove = {
		id,
		name: raw.name,
		type: raw.type,
		category: raw.category,
		power: raw.power,
		accuracy: raw.accuracy,
		pp: raw.pp
	};
	for (let gen = 1; gen <= generation; gen += 1) {
		Object.assign(value, raw.changes[gen] ?? {});
	}
	return value;
}

export function findMoveIdByName(name: string): string | null {
	const wanted = name.trim().toLowerCase();
	for (const [id, move] of Object.entries(MOVES.moves)) {
		if (move.name.toLowerCase() === wanted) return id;
	}
	return null;
}

function learnsetMasks(speciesId: string): Map<string, number> {
	let masks = learnsetCache.get(speciesId);
	if (!masks) {
		masks = new Map(LEARNSETS[speciesId] ?? []);
		learnsetCache.set(speciesId, masks);
	}
	return masks;
}

/** Moves the species can know in a generation, sorted by name. */
export function legalMoves(generation: number, speciesId: string): TeamMove[] {
	const key = `${generation}:${speciesId}`;
	const cached = legalMoveCache.get(key);
	if (cached) return cached;
	const bit = 1 << (generation - 1);
	const available = moveSet(generation);
	const moves: TeamMove[] = [];
	for (const [moveId, mask] of learnsetMasks(speciesId)) {
		if (!(mask & bit) || !available.has(moveId)) continue;
		const move = getMove(generation, moveId);
		if (move) moves.push(move);
	}
	moves.sort((a, b) => a.name.localeCompare(b.name));
	legalMoveCache.set(key, moves);
	return moves;
}

export function isMoveLegal(generation: number, speciesId: string, moveId: string): boolean {
	const mask = learnsetMasks(speciesId).get(moveId);
	return Boolean(mask && mask & (1 << (generation - 1)) && moveSet(generation).has(moveId));
}

/** True when the move exists in the generation, whether or not the species learns it. */
export function isMoveAvailable(generation: number, moveId: string): boolean {
	return moveSet(generation).has(moveId) && Boolean(MOVES.moves[moveId]);
}

/** Every move that exists in a generation, sorted by name. */
export function allMoves(generation: number): TeamMove[] {
	let list = allMoveCache.get(generation);
	if (!list) {
		// Deduplicate defensively: generations may list an id more than once.
		list = [...new Set(MOVES.lists[generation] ?? [])]
			.map((id) => getMove(generation, id))
			.filter((move): move is TeamMove => Boolean(move))
			.sort((a, b) => a.name.localeCompare(b.name));
		allMoveCache.set(generation, list);
	}
	return list;
}

/** Types Hidden Power can take in a generation (empty when the move is absent). */
export function hiddenPowerTypes(generation: number): string[] {
	let types = hiddenPowerTypeCache.get(generation);
	if (!types) {
		types =
			generation >= 2 && generation <= 7
				? typeList(generation).filter((type) => type !== 'Normal' && type !== 'Fairy')
				: [];
		hiddenPowerTypeCache.set(generation, types);
	}
	return types;
}

/** Base-power bounds for Hidden Power; `null` where the move does not exist. */
export function hiddenPowerPowerRange(
	generation: number
): { min: number; max: number } | null {
	if (generation === 2) return { min: 31, max: 70 };
	if (generation >= 3 && generation <= 5) return { min: 30, max: 70 };
	if (generation === 6 || generation === 7) return { min: 60, max: 60 };
	return null;
}

/**
 * The move as this Pokémon uses it. Hidden Power resolves to the chosen type and
 * power; until a type is selected it stays untyped and is left out of damage
 * calculations.
 */
export function slotMove(
	generation: number,
	slot: TeamSlot,
	moveId: string
): TeamMove | null {
	const move = getMove(generation, moveId);
	if (!move || moveId !== 'hiddenpower') return move;

	const types = hiddenPowerTypes(generation);
	const chosen = slot.hiddenPower?.type;
	const type = chosen && types.includes(chosen) ? chosen : undefined;
	if (!type) return { ...move, power: 0 };

	const range = hiddenPowerPowerRange(generation);
	let power = slot.hiddenPower?.power;
	if (range) {
		if (range.min === range.max) power = range.max;
		else if (power !== undefined) {
			power = Math.min(range.max, Math.max(range.min, Math.round(power)));
		}
	}
	return { ...move, name: `Hidden Power ${type}`, type, power: power ?? 0 };
}

/** Clamps Hidden Power settings to what a generation allows. */
export function sanitizeHiddenPower(
	generation: number,
	moves: string[],
	hiddenPower: HiddenPower | undefined
): HiddenPower | undefined {
	if (!hiddenPower || !moves.includes('hiddenpower')) return undefined;
	const types = hiddenPowerTypes(generation);
	const range = hiddenPowerPowerRange(generation);
	if (types.length === 0 || !range) return undefined;

	const type =
		hiddenPower.type && types.includes(hiddenPower.type) ? hiddenPower.type : undefined;
	let power = hiddenPower.power;
	if (range.min === range.max) power = type ? range.max : undefined;
	else if (power !== undefined) {
		power = Math.min(range.max, Math.max(range.min, Math.round(power)));
	}
	if (!type && power === undefined) return undefined;

	const cleaned: HiddenPower = {};
	if (type) cleaned.type = type;
	if (power !== undefined) cleaned.power = power;
	return cleaned;
}

export function itemsForGeneration(generation: number): { id: string; name: string }[] {
	let list = itemCache.get(generation);
	if (!list) {
		list = (ITEMS.lists[generation] ?? [])
			.map((id) => ({ id, name: ITEMS.items[id] }))
			.filter((item) => Boolean(item.name))
			.sort((a, b) => a.name.localeCompare(b.name));
		itemCache.set(generation, list);
	}
	return list;
}

export function getItemName(id: string): string | undefined {
	return ITEMS.items[id];
}

export function isItemLegal(generation: number, id: string): boolean {
	return (ITEMS.lists[generation] ?? []).includes(id);
}

export function typeList(generation: number): string[] {
	return TYPES.gens[generation] ?? [];
}

export function typeEffectiveness(
	generation: number,
	attacking: string,
	defending: string
): number {
	return TYPES.charts[generation]?.[attacking]?.[defending] ?? 1;
}

export function abilityOptions(generation: number, speciesId: string): string[] {
	return speciesSnapshot(generation, speciesId)?.abilities ?? [];
}

export interface StatRow {
	key: 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'spc';
	label: string;
	value: number;
}

/** Base stats for the generation; Gen 1 shows a single Special stat. */
export function statRows(generation: number, speciesId: string): StatRow[] {
	const stats = speciesSnapshot(generation, speciesId)?.stats;
	if (!stats) return [];
	const [hp, atk, def, spa, spd, spe] = stats;
	if (generation === 1) {
		return [
			{ key: 'hp', label: 'HP', value: hp },
			{ key: 'atk', label: 'Attack', value: atk },
			{ key: 'def', label: 'Defense', value: def },
			{ key: 'spc', label: 'Special', value: spa },
			{ key: 'spe', label: 'Speed', value: spe }
		];
	}
	return [
		{ key: 'hp', label: 'HP', value: hp },
		{ key: 'atk', label: 'Attack', value: atk },
		{ key: 'def', label: 'Defense', value: def },
		{ key: 'spa', label: 'Sp. Atk', value: spa },
		{ key: 'spd', label: 'Sp. Def', value: spd },
		{ key: 'spe', label: 'Speed', value: spe }
	];
}

export function baseStatTotal(generation: number, speciesId: string): number {
	return statRows(generation, speciesId).reduce((total, stat) => total + stat.value, 0);
}

/** Compact power label for a move (`Status` / `90 BP` / `—` for variable damage). */
export function movePowerLabel(move: TeamMove): string {
	if (move.category === 'Status') return 'Status';
	return move.power > 0 ? `${move.power} BP` : '—';
}

export function filledSlots(slots: (TeamSlot | null)[]): TeamSlot[] {
	return slots.filter((slot): slot is TeamSlot => Boolean(slot));
}

export interface DefensiveProfileEntry {
	type: string;
	weak: number;
	resist: number;
	immune: number;
	members: { name: string; multiplier: number }[];
}

/** How the team's typing fares against each attacking type. */
export function defensiveProfile(
	generation: number,
	slots: (TeamSlot | null)[]
): DefensiveProfileEntry[] {
	const members = filledSlots(slots);
	return typeList(generation).map((type) => {
		const entry: DefensiveProfileEntry = { type, weak: 0, resist: 0, immune: 0, members: [] };
		for (const slot of members) {
			const snapshot = speciesSnapshot(generation, slot.speciesId);
			if (!snapshot) continue;
			let multiplier = 1;
			for (const defending of snapshot.types) {
				multiplier *= typeEffectiveness(generation, type, defending);
			}
			entry.members.push({ name: slot.name, multiplier });
			if (multiplier === 0) entry.immune += 1;
			else if (multiplier > 1) entry.weak += 1;
			else if (multiplier < 1) entry.resist += 1;
		}
		return entry;
	});
}

export interface OffensiveCoverageEntry {
	type: string;
	superEffective: number;
	neutral: number;
	resisted: number;
	immune: number;
	/** At least one damaging move hits this type super effectively. */
	covered: boolean;
}

/** How the team's damaging moves fare against each defending type. */
export function offensiveCoverage(
	generation: number,
	slots: (TeamSlot | null)[]
): OffensiveCoverageEntry[] {
	const moves: TeamMove[] = [];
	for (const slot of filledSlots(slots)) {
		for (const moveId of slot.moves) {
			const move = slotMove(generation, slot, moveId);
			if (!move || move.power <= 0 || move.category === 'Status') continue;
			if (!typeList(generation).includes(move.type)) continue;
			moves.push(move);
		}
	}
	return typeList(generation).map((type) => {
		const entry: OffensiveCoverageEntry = {
			type,
			superEffective: 0,
			neutral: 0,
			resisted: 0,
			immune: 0,
			covered: false
		};
		for (const move of moves) {
			const multiplier = typeEffectiveness(generation, move.type, type);
			if (multiplier === 0) entry.immune += 1;
			else if (multiplier > 1) entry.superEffective += 1;
			else if (multiplier < 1) entry.resisted += 1;
			else entry.neutral += 1;
		}
		entry.covered = entry.superEffective > 0;
		return entry;
	});
}

/** Attacking types that hit at least `threshold` team members super effectively. */
export function weakTypes(
	generation: number,
	slots: (TeamSlot | null)[],
	threshold = 3
): DefensiveProfileEntry[] {
	return defensiveProfile(generation, slots)
		.filter((entry) => entry.weak >= threshold)
		.sort((a, b) => b.weak - a.weak);
}

/** Defending types that no damaging team move hits super effectively. */
export function uncoveredTypes(
	generation: number,
	slots: (TeamSlot | null)[]
): string[] {
	return offensiveCoverage(generation, slots)
		.filter((entry) => !entry.covered)
		.map((entry) => entry.type);
}

export interface DefensiveMemberDetail {
	name: string;
	sprite: string;
	dex: number;
	/** Damage multiplier this attacking type deals to the member. */
	multiplier: number;
}

/** Every team member's matchup against one attacking type (for a cell drill-down). */
export function defensiveMembersForType(
	generation: number,
	slots: (TeamSlot | null)[],
	type: string
): DefensiveMemberDetail[] {
	const rows: DefensiveMemberDetail[] = [];
	for (const slot of filledSlots(slots)) {
		const snapshot = speciesSnapshot(generation, slot.speciesId);
		if (!snapshot) continue;
		let multiplier = 1;
		for (const defending of snapshot.types) {
			multiplier *= typeEffectiveness(generation, type, defending);
		}
		rows.push({ name: slot.name, sprite: slot.sprite, dex: slot.dex, multiplier });
	}
	return rows;
}

export interface OffensiveMoveDetail {
	pokemon: string;
	sprite: string;
	dex: number;
	moveId: string;
	moveName: string;
	moveType: string;
	/** Damage multiplier this move deals to the selected defending type. */
	multiplier: number;
}

/** Every damaging team move against one defending type (for a cell drill-down). */
export function offensiveMovesForType(
	generation: number,
	slots: (TeamSlot | null)[],
	type: string
): OffensiveMoveDetail[] {
	const rows: OffensiveMoveDetail[] = [];
	for (const slot of filledSlots(slots)) {
		for (const moveId of slot.moves) {
			const move = slotMove(generation, slot, moveId);
			if (!move || move.power <= 0 || move.category === 'Status') continue;
			if (!typeList(generation).includes(move.type)) continue;
			rows.push({
				pokemon: slot.name,
				sprite: slot.sprite,
				dex: slot.dex,
				moveId,
				moveName: move.name,
				moveType: move.type,
				multiplier: typeEffectiveness(generation, move.type, type)
			});
		}
	}
	return rows;
}

/**
 * Drops options that do not exist in a generation (used after a gen change or
 * import). Moves the species cannot normally learn are kept — the builder
 * allows those deliberately and flags them in the UI — but moves that do not
 * exist in the generation at all are removed.
 */
export function sanitizeSlot(generation: number, slot: TeamSlot | null): TeamSlot | null {
	if (!slot) return null;
	const species = findSpeciesForGeneration(generation, slot.speciesId);
	if (!species) return null;
	const abilities = abilityOptions(generation, slot.speciesId);
	const cleaned: TeamSlot = {
		speciesId: slot.speciesId,
		dex: species.dex,
		name: species.name,
		sprite: species.sprite,
		moves: slot.moves.filter((moveId) => isMoveAvailable(generation, moveId)).slice(0, 4)
	};
	const hiddenPower = sanitizeHiddenPower(generation, cleaned.moves, slot.hiddenPower);
	if (hiddenPower) cleaned.hiddenPower = hiddenPower;
	if (slot.ability && abilities.includes(slot.ability)) cleaned.ability = slot.ability;
	if (slot.item && isItemLegal(generation, slot.item)) cleaned.item = slot.item;
	return cleaned;
}
