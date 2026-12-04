import { describe, expect, it } from 'vitest';
import type { TeamSlot } from '../types';
import { exportShowdownTeam, parseShowdownTeam } from './showdown';
import {
	teamGenerationLabel,
	teamSpriteDir,
	teamSpriteUrl,
	serebiiMoveUrl
} from './team-meta';
import {
	abilityOptions,
	allMoves,
	baseStatTotal,
	defensiveMembersForType,
	defensiveProfile,
	findSpeciesForGeneration,
	getItemName,
	getMove,
	hiddenPowerPowerRange,
	hiddenPowerTypes,
	isItemLegal,
	isMoveAvailable,
	isMoveLegal,
	itemsForGeneration,
	legalMoves,
	offensiveCoverage,
	offensiveMovesForType,
	sanitizeSlot,
	searchTeamSpecies,
	slotMove,
	speciesPool,
	speciesSnapshot,
	statRows,
	typeEffectiveness,
	typeList,
	uncoveredTypes,
	weakTypes
} from './team';

function slot(speciesId: string, moves: string[] = []): TeamSlot {
	const species = findSpeciesForGeneration(9, speciesId) ?? findSpeciesForGeneration(1, speciesId);
	return {
		speciesId,
		dex: species?.dex ?? 0,
		name: species?.name ?? speciesId,
		sprite: species?.sprite ?? speciesId,
		moves
	};
}

describe('team species pool', () => {
	it('limits earlier generations to their national dex', () => {
		const gen1 = speciesPool(1).map((species) => species.id);
		expect(gen1).toContain('bulbasaur');
		expect(gen1).toContain('mew');
		expect(gen1).not.toContain('chikorita');
		expect(gen1).toHaveLength(151);

		const gen2 = speciesPool(2).map((species) => species.id);
		expect(gen2).toContain('chikorita');
		expect(gen2).not.toContain('treecko');
	});

	it('uses the SwSh/SV roster for recent generations', () => {
		// Pidgeot is missing from Sword/Shield and Scarlet/Violet.
		expect(findSpeciesForGeneration(8, 'pidgeot')).toBeUndefined();
		expect(findSpeciesForGeneration(9, 'pidgeot')).toBeUndefined();
		expect(findSpeciesForGeneration(8, 'corviknight')).toBeDefined();
		expect(findSpeciesForGeneration(9, 'miraidon')).toBeDefined();
	});

	it('includes real formes but not cosmetic or battle-only ones', () => {
		expect(findSpeciesForGeneration(4, 'rotomwash')).toBeDefined();
		expect(findSpeciesForGeneration(9, 'samurotthisui')).toBeDefined();
		expect(findSpeciesForGeneration(3, 'deoxysattack')).toBeDefined();
		expect(findSpeciesForGeneration(6, 'charizardmegax')).toBeUndefined();
	});

	it('searches names and dex numbers within the pool', () => {
		expect(searchTeamSpecies(1, 'char')[0].id).toBe('charmander');
		expect(searchTeamSpecies(1, '150')[0].id).toBe('mewtwo');
		expect(searchTeamSpecies(1, 'chikorita')).toHaveLength(0);
	});
});

describe('generation-accurate species data', () => {
	it('changes types between generations', () => {
		expect(speciesSnapshot(1, 'magnemite')?.types).toEqual(['Electric']);
		expect(speciesSnapshot(2, 'magnemite')?.types).toEqual(['Electric', 'Steel']);
		expect(speciesSnapshot(5, 'clefairy')?.types).toEqual(['Normal']);
		expect(speciesSnapshot(6, 'clefairy')?.types).toEqual(['Fairy']);
	});

	it('shows Gen 1 as one Special stat and later gens as Sp. Atk/Sp. Def', () => {
		const gen1 = statRows(1, 'mewtwo');
		expect(gen1.find((stat) => stat.key === 'spc')?.value).toBe(154);
		expect(gen1.some((stat) => stat.key === 'spa')).toBe(false);

		const gen6 = statRows(6, 'mewtwo');
		expect(gen6.find((stat) => stat.key === 'spa')?.value).toBe(154);
		expect(gen6.find((stat) => stat.key === 'spd')?.value).toBe(90);
	});

	it('limits abilities to the generation', () => {
		expect(abilityOptions(1, 'bulbasaur')).toEqual([]);
		expect(abilityOptions(3, 'magnemite')).not.toContain('Analytic');
		expect(abilityOptions(5, 'magnemite')).toContain('Analytic');
	});

	it('computes base stat totals from the generation snapshot', () => {
		expect(baseStatTotal(1, 'mewtwo')).toBe(106 + 110 + 90 + 154 + 130);
		expect(baseStatTotal(6, 'mewtwo')).toBe(106 + 110 + 90 + 154 + 90 + 130);
	});
});

describe('generation-accurate moves', () => {
	it('uses per-generation move data', () => {
		expect(getMove(3, 'leechlife')?.power).toBe(20);
		expect(getMove(7, 'leechlife')?.power).toBe(80);
		expect(getMove(1, 'bite')?.type).toBe('Normal');
		expect(getMove(2, 'bite')?.type).toBe('Dark');
	});

	it('restricts moves to the species learnset and the generation', () => {
		expect(isMoveLegal(1, 'bulbasaur', 'tackle')).toBe(true);
		expect(isMoveLegal(1, 'bulbasaur', 'gigadrain')).toBe(false);
		expect(isMoveLegal(9, 'bulbasaur', 'gigadrain')).toBe(true);
		// Bide was a Gen 1/2 TM and a Virtual Console transfer, but not Gen 3–6.
		expect(isMoveLegal(1, 'bulbasaur', 'bide')).toBe(true);
		expect(isMoveLegal(4, 'bulbasaur', 'bide')).toBe(false);
		expect(isMoveLegal(7, 'bulbasaur', 'bide')).toBe(true);
		// Pursuit was removed from the games in Gen 8.
		expect(isMoveLegal(7, 'absol', 'pursuit')).toBe(true);
		expect(isMoveLegal(8, 'absol', 'pursuit')).toBe(false);
	});

	it('lists legal moves alphabetically', () => {
		const moves = legalMoves(9, 'bulbasaur');
		expect(moves.length).toBeGreaterThan(50);
		const names = moves.map((move) => move.name);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
	});

	it('includes moves inherited from a pre-evolution', () => {
		// Sunflora only learns Synthesis through Sunkern in Gens 2 and 3.
		expect(isMoveLegal(2, 'sunflora', 'synthesis')).toBe(true);
		expect(isMoveLegal(3, 'sunflora', 'synthesis')).toBe(true);
		expect(legalMoves(2, 'sunflora').some((move) => move.id === 'synthesis')).toBe(true);
	});

	it('gives formes the movepool of their base species', () => {
		expect(legalMoves(8, 'venusaurgmax').length).toBeGreaterThan(50);
		expect(isMoveLegal(8, 'venusaurgmax', 'sludgebomb')).toBe(true);
		expect(isMoveLegal(5, 'rotomwash', 'thunderbolt')).toBe(true);
		expect(isMoveLegal(5, 'arceusbug', 'judgment')).toBe(true);
	});

	it('lists every move in a generation separately from legality', () => {
		const moves = allMoves(2);
		expect(moves.length).toBeGreaterThan(150);
		const names = moves.map((move) => move.name);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		expect(moves.some((move) => move.id === 'synthesis')).toBe(true);
		expect(isMoveAvailable(2, 'surf')).toBe(true);
		expect(isMoveAvailable(2, 'moonblast')).toBe(false);
	});
});

describe('hidden power', () => {
	it('offers the legal types and power range per generation', () => {
		expect(hiddenPowerTypes(1)).toEqual([]);
		expect(hiddenPowerTypes(2)).toHaveLength(16);
		expect(hiddenPowerTypes(2)).not.toContain('Normal');
		expect(hiddenPowerTypes(7)).toHaveLength(16);
		expect(hiddenPowerTypes(7)).not.toContain('Fairy');
		expect(hiddenPowerTypes(8)).toEqual([]);
		expect(hiddenPowerPowerRange(2)).toEqual({ min: 31, max: 70 });
		expect(hiddenPowerPowerRange(5)).toEqual({ min: 30, max: 70 });
		expect(hiddenPowerPowerRange(7)).toEqual({ min: 60, max: 60 });
		expect(hiddenPowerPowerRange(8)).toBeNull();
	});

	it('resolves the chosen type and power for a slot', () => {
		const base = slot('sunflora', ['hiddenpower']);
		expect(slotMove(2, base, 'hiddenpower')).toMatchObject({
			name: 'Hidden Power',
			power: 0
		});
		expect(
			slotMove(2, { ...base, hiddenPower: { type: 'Fire', power: 68 } }, 'hiddenpower')
		).toMatchObject({ name: 'Hidden Power Fire', type: 'Fire', power: 68 });
		// Gen 6+ is always 60 BP once a type is chosen.
		expect(
			slotMove(7, { ...base, hiddenPower: { type: 'Ice' } }, 'hiddenpower')
		).toMatchObject({ name: 'Hidden Power Ice', type: 'Ice', power: 60 });
	});

	it('counts the chosen type toward offensive coverage', () => {
		const hp = {
			...slot('sunflora', ['hiddenpower']),
			hiddenPower: { type: 'Fire', power: 68 }
		};
		const coverage = offensiveCoverage(2, [hp]);
		expect(coverage.find((entry) => entry.type === 'Grass')?.covered).toBe(true);
		expect(coverage.find((entry) => entry.type === 'Water')?.covered).toBe(false);
		// Unconfigured Hidden Power is left out of damage calculations.
		const plain = offensiveCoverage(2, [slot('sunflora', ['hiddenpower'])]);
		expect(plain.every((entry) => !entry.covered)).toBe(true);
	});

	it('clamps hidden power settings when the generation changes', () => {
		const fire = {
			...slot('sunflora', ['hiddenpower']),
			hiddenPower: { type: 'Fire', power: 99 }
		};
		expect(sanitizeSlot(2, fire)?.hiddenPower).toEqual({ type: 'Fire', power: 70 });
		expect(
			sanitizeSlot(7, { ...fire, hiddenPower: { type: 'Ice' } })?.hiddenPower
		).toEqual({ type: 'Ice', power: 60 });
		// Removed when Hidden Power is not assigned or not in the generation.
		expect(sanitizeSlot(6, { ...fire, moves: ['synthesis'] })?.hiddenPower).toBeUndefined();
		const gen8 = sanitizeSlot(8, slot('venusaur', ['hiddenpower']));
		expect(gen8?.moves).toEqual([]);
		expect(gen8?.hiddenPower).toBeUndefined();
	});
});

describe('items', () => {
	it('has no held items in Gen 1 and gen-accurate items later', () => {
		expect(itemsForGeneration(1)).toHaveLength(0);
		expect(isItemLegal(2, 'leftovers')).toBe(true);
		expect(getItemName('leftovers')).toBe('Leftovers');
		expect(isItemLegal(6, 'charizarditex')).toBe(true);
		expect(isItemLegal(8, 'charizarditex')).toBe(false);
		expect(isItemLegal(8, 'heavydutyboots')).toBe(true);
	});
});

describe('type charts', () => {
	it('applies the Gen 1 Ghost/Psychic quirk and the Fairy cutoff', () => {
		expect(typeEffectiveness(1, 'Ghost', 'Psychic')).toBe(0);
		expect(typeEffectiveness(2, 'Ghost', 'Psychic')).toBe(2);
		expect(typeList(5)).not.toContain('Fairy');
		expect(typeList(6)).toContain('Fairy');
		expect(typeEffectiveness(6, 'Fairy', 'Dragon')).toBe(2);
	});
});

describe('generation sprites', () => {
	it('uses in-game sprites for Gens 1–5, dex renders for 6–7 and HOME for 8–9', () => {
		expect(teamSpriteDir(1)).toBe('gen1');
		expect(teamSpriteDir(5)).toBe('gen5');
		expect(teamSpriteDir(6)).toBe('dex');
		expect(teamSpriteDir(7)).toBe('dex');
		expect(teamSpriteDir(8)).toBe('home-centered');
		expect(teamSpriteDir(9)).toBe('home-centered');
		expect(teamSpriteUrl(3, 'pikachu')).toBe(
			'https://play.pokemonshowdown.com/sprites/gen3/pikachu.png'
		);
		expect(teamSpriteUrl(9, 'rotom-wash')).toContain('/home-centered/rotom-wash.png');
	});

	it('labels generations with their region', () => {
		expect(teamGenerationLabel(1)).toBe('Gen 1 · Kanto');
		expect(teamGenerationLabel(9)).toBe('Gen 9 · Paldea');
	});

	it('builds generation-specific Serebii move links', () => {
		expect(serebiiMoveUrl('Flamethrower', 6)).toBe(
			'https://www.serebii.net/attackdex-xy/flamethrower.shtml'
		);
		expect(serebiiMoveUrl('Flamethrower', 9)).toBe(
			'https://www.serebii.net/attackdex-sv/flamethrower.shtml'
		);
		expect(serebiiMoveUrl('Flamethrower', 1)).toBe(
			'https://www.serebii.net/attackdex/flamethrower.shtml'
		);
		expect(serebiiMoveUrl('Will-O-Wisp', 6)).toContain('/will-o-wisp.shtml');
		expect(serebiiMoveUrl('King\'s Shield', 6)).toContain('/king\'sshield.shtml');
		expect(serebiiMoveUrl('Hidden Power Water', 6)).toContain('/hiddenpower.shtml');
		expect(serebiiMoveUrl('Flamethrower', 0)).toBeNull();
	});
});

describe('team analysis', () => {
	it('summarises defensive weaknesses and resistances', () => {
		const profile = defensiveProfile(1, [slot('charmander'), slot('squirtle'), null]);
		const water = profile.find((entry) => entry.type === 'Water');
		const grass = profile.find((entry) => entry.type === 'Grass');
		expect(water?.weak).toBe(1);
		expect(grass?.resist).toBe(1);
		expect(weakTypes(1, [slot('charmander'), slot('squirtle')], 2)).toHaveLength(0);
	});

	it('summarises offensive coverage from damaging moves', () => {
		const coverage = offensiveCoverage(1, [slot('charmander', ['ember'])]);
		expect(coverage.find((entry) => entry.type === 'Grass')?.covered).toBe(true);
		expect(coverage.find((entry) => entry.type === 'Water')?.covered).toBe(false);
		expect(uncoveredTypes(1, [slot('charmander', ['ember'])])).toContain('Water');
	});

	it('breaks defensive matchups down per Pokémon for a clicked type', () => {
		const members = defensiveMembersForType(
			1,
			[slot('charmander'), slot('squirtle')],
			'Water'
		);
		expect(members.find((member) => member.name === 'Charmander')?.multiplier).toBe(2);
		expect(members.find((member) => member.name === 'Squirtle')?.multiplier).toBe(0.5);
	});

	it('breaks offensive coverage down per move for a clicked type', () => {
		const moves = offensiveMovesForType(1, [slot('charmander', ['ember'])], 'Grass');
		expect(moves).toHaveLength(1);
		expect(moves[0]).toMatchObject({ pokemon: 'Charmander', moveName: 'Ember', multiplier: 2 });
	});

	it('keeps non-learnable moves that exist in the generation', () => {
		// Surf is a Gen 2 move Sunflora cannot learn, but the builder permits it.
		const kept = sanitizeSlot(2, { ...slot('sunflora', ['synthesis', 'surf']) });
		expect(kept?.moves).toEqual(['synthesis', 'surf']);

		// Moonblast does not exist in Gen 1, so it is dropped.
		const dropped = sanitizeSlot(1, slot('bulbasaur', ['tackle', 'moonblast']));
		expect(dropped?.moves).toEqual(['tackle']);

		// Species missing from the generation are still removed entirely.
		expect(sanitizeSlot(1, slot('garchomp', ['earthquake']))).toBeNull();
	});
});

describe('Showdown text import/export', () => {
	const text = `Charizard @ Charizardite X
Ability: Blaze
- Flamethrower
- Dragon Claw
- Roost
- Earthquake

Pikachu (M) @ Light Ball
Ability: Static
- Thunderbolt
- Surf`;

	it('parses species, item, ability and moves', () => {
		const { slots, errors } = parseShowdownTeam(6, text);
		expect(errors).toEqual([]);
		expect(slots[0]).toMatchObject({
			speciesId: 'charizard',
			item: 'charizarditex',
			ability: 'Blaze',
			moves: ['flamethrower', 'dragonclaw', 'roost', 'earthquake']
		});
		expect(slots[1]).toMatchObject({ speciesId: 'pikachu', item: 'lightball' });
		expect(slots[2]).toBeNull();
	});

	it('imports non-learnable moves but rejects moves absent from the generation', () => {
		const { slots, errors } = parseShowdownTeam(
			1,
			'Bulbasaur @ Leftovers\nAbility: Chlorophyll\n- Flamethrower\n- Moonblast'
		);
		expect(slots[0]?.item).toBeUndefined();
		expect(slots[0]?.ability).toBeUndefined();
		// Flamethrower exists in Gen 1 even though Bulbasaur cannot learn it.
		expect(slots[0]?.moves).toEqual(['flamethrower']);
		expect(errors).toEqual([
			'Leftovers: not a held item in this generation.',
			'Moonblast: not a move in this generation.'
		]);
	});

	it('round-trips a team through export and re-import', () => {
		const { slots } = parseShowdownTeam(6, text);
		const exported = exportShowdownTeam(6, slots);
		const reimported = parseShowdownTeam(6, exported);
		expect(reimported.errors).toEqual([]);
		expect(reimported.slots[0]?.speciesId).toBe('charizard');
		expect(reimported.slots[0]?.moves).toEqual(slots[0]?.moves);
	});

	it('exports and imports the chosen Hidden Power type', () => {
		const hpSlot: TeamSlot = {
			...slot('sunflora', ['hiddenpower', 'synthesis']),
			hiddenPower: { type: 'Fire', power: 68 }
		};
		const exported = exportShowdownTeam(2, [hpSlot, null, null, null, null, null]);
		expect(exported).toContain('- Hidden Power Fire');
		const { slots, errors } = parseShowdownTeam(2, exported);
		expect(errors).toEqual([]);
		expect(slots[0]?.moves).toContain('hiddenpower');
		expect(slots[0]?.hiddenPower).toEqual({ type: 'Fire' });
	});

	it('accepts bracketed Hidden Power types and rejects impossible ones', () => {
		const { slots, errors } = parseShowdownTeam(7, 'Sunflora\n- Hidden Power [Ice]');
		expect(errors).toEqual([]);
		expect(slots[0]?.hiddenPower).toEqual({ type: 'Ice', power: 60 });

		const invalid = parseShowdownTeam(2, 'Sunflora\n- Hidden Power Fairy');
		expect(invalid.slots[0]?.moves).toEqual([]);
		expect(invalid.errors).toEqual([
			'Hidden Power Fairy: not a valid Hidden Power type in this generation.'
		]);
	});
});
