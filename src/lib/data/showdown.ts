import type { TeamSlot } from '../types';
import {
	findSpeciesForGeneration,
	getItemName,
	getMove,
	isItemLegal,
	isMoveLegal,
	itemsForGeneration,
	legalMoves,
	abilityOptions,
	genderOptions
} from './team';

/** Parses a Pokémon Showdown text team into slots for one generation. */
export function parseShowdownTeam(
	generation: number,
	text: string
): { slots: (TeamSlot | null)[]; errors: string[] } {
	const blocks = text
		.replace(/\r\n?/g, '\n')
		.split(/\n\s*\n/)
		.map((block) => block.split('\n').map((line) => line.trim()))
		.filter((lines) => lines.some(Boolean));

	const slots: (TeamSlot | null)[] = [];
	const errors: string[] = [];
	const itemIdsByName = new Map(
		itemsForGeneration(generation).map((item) => [item.name.toLowerCase(), item.id])
	);

	for (const lines of blocks) {
		if (slots.length >= 6) {
			errors.push('Only the first six Pokémon were imported.');
			break;
		}

		let header = lines[0] ?? '';
		let itemName = '';
		const atIndex = header.indexOf(' @ ');
		if (atIndex >= 0) {
			itemName = header.slice(atIndex + 3).trim();
			header = header.slice(0, atIndex).trim();
		}

		let gender: TeamSlot['gender'];
		const genderMatch = /\s*\((M|F)\)\s*$/i.exec(header);
		if (genderMatch) {
			gender = genderMatch[1].toUpperCase() === 'M' ? 'male' : 'female';
			header = header.slice(0, genderMatch.index).trim();
		}

		// "Nickname (Species)" when a nickname is present.
		const nicknameMatch = /^(.+?)\s+\((.+)\)$/.exec(header);
		const speciesName = nicknameMatch ? nicknameMatch[2] : header;
		const speciesId = speciesName.toLowerCase().replace(/[^a-z0-9]+/g, '');
		const species = findSpeciesForGeneration(generation, speciesId);
		if (!species) {
			errors.push(`${speciesName || header}: not available in this generation.`);
			continue;
		}

		const slot: TeamSlot = {
			speciesId: species.id,
			dex: species.dex,
			name: species.name,
			sprite: species.sprite,
			moves: []
		};

		const abilityLine = lines.find((line) => /^Ability:\s*/i.test(line));
		if (abilityLine) {
			const value = abilityLine.replace(/^Ability:\s*/i, '').trim();
			const match = abilityOptions(generation, species.id).find(
				(ability) => ability.toLowerCase() === value.toLowerCase()
			);
			if (match) slot.ability = match;
		}

		const explicitGender = lines.find((line) => /^Gender:\s*/i.test(line));
		if (explicitGender) {
			const value = explicitGender.replace(/^Gender:\s*/i, '').trim().toUpperCase();
			if (value === 'M') gender = 'male';
			else if (value === 'F') gender = 'female';
		}
		if (gender && genderOptions(generation, species.id).includes(gender)) {
			slot.gender = gender;
		}

		if (itemName) {
			const itemId = itemIdsByName.get(itemName.toLowerCase());
			if (itemId && isItemLegal(generation, itemId)) slot.item = itemId;
			else errors.push(`${itemName}: not a held item in this generation.`);
		}

		const legal = new Set(legalMoves(generation, species.id).map((move) => move.id));
		for (const line of lines) {
			const moveMatch = /^-\s*(.+)$/.exec(line);
			if (!moveMatch) continue;
			const moveName = moveMatch[1].trim();
			const moveId = moveName.toLowerCase().replace(/[^a-z0-9]+/g, '');
			if (!legal.has(moveId) || !isMoveLegal(generation, species.id, moveId)) {
				errors.push(`${moveName}: not learnable by ${species.name} in this generation.`);
				continue;
			}
			if (!slot.moves.includes(moveId)) slot.moves.push(moveId);
			if (slot.moves.length === 4) break;
		}

		slots.push(slot);
	}

	while (slots.length < 6) slots.push(null);
	return { slots, errors };
}

/** Serializes slots into a Pokémon Showdown text team. */
export function exportShowdownTeam(generation: number, slots: (TeamSlot | null)[]): string {
	const sets: string[] = [];
	for (const slot of slots) {
		if (!slot) continue;
		const lines: string[] = [];
		const item = slot.item ? getItemName(slot.item) : undefined;
		lines.push(`${slot.name}${item ? ` @ ${item}` : ''}`);
		if (slot.ability) lines.push(`Ability: ${slot.ability}`);
		if (slot.gender === 'male') lines.push('Gender: M');
		else if (slot.gender === 'female') lines.push('Gender: F');
		for (const moveId of slot.moves) {
			const move = getMove(generation, moveId);
			if (move) lines.push(`- ${move.name}`);
		}
		sets.push(lines.join('\n'));
	}
	return sets.join('\n\n');
}
