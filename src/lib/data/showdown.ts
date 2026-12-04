import type { HiddenPower, TeamSlot } from '../types';
import {
	abilityOptions,
	findSpeciesForGeneration,
	getItemName,
	hiddenPowerPowerRange,
	hiddenPowerTypes,
	isItemLegal,
	isMoveAvailable,
	itemsForGeneration,
	slotMove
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

		// Strip a Showdown gender marker; the builder does not store gender.
		const genderMatch = /\s*\((M|F)\)\s*$/i.exec(header);
		if (genderMatch) header = header.slice(0, genderMatch.index).trim();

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

		if (itemName) {
			const itemId = itemIdsByName.get(itemName.toLowerCase());
			if (itemId && isItemLegal(generation, itemId)) slot.item = itemId;
			else errors.push(`${itemName}: not a held item in this generation.`);
		}

		// Non-learnable moves are imported too: the builder allows them and the
		// team view flags them. Only moves absent from the generation are errors.
		for (const line of lines) {
			const moveMatch = /^-\s*(.+)$/.exec(line);
			if (!moveMatch) continue;
			const moveName = moveMatch[1].trim();

			// "Hidden Power Fire" / "Hidden Power [Fire]" carry the chosen type.
			const hiddenPowerMatch = /^hidden\s*power(?:\s*\[?\s*([a-z]+)\s*\]?)?$/i.exec(
				moveName
			);
			let moveId: string;
			let hiddenPower: HiddenPower | undefined;
			if (hiddenPowerMatch) {
				moveId = 'hiddenpower';
				const suffix = hiddenPowerMatch[1];
				if (suffix) {
					const type = hiddenPowerTypes(generation).find(
						(entry) => entry.toLowerCase() === suffix.toLowerCase()
					);
					if (!type) {
						errors.push(
							`${moveName}: not a valid Hidden Power type in this generation.`
						);
						continue;
					}
					const range = hiddenPowerPowerRange(generation);
					hiddenPower =
						range && range.min === range.max
							? { type, power: range.max }
							: { type };
				}
			} else {
				moveId = moveName.toLowerCase().replace(/[^a-z0-9]+/g, '');
			}

			if (!isMoveAvailable(generation, moveId)) {
				errors.push(`${moveName}: not a move in this generation.`);
				continue;
			}
			if (hiddenPower) slot.hiddenPower = hiddenPower;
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
		for (const moveId of slot.moves) {
			const move = slotMove(generation, slot, moveId);
			if (move) lines.push(`- ${move.name}`);
		}
		sets.push(lines.join('\n'));
	}
	return sets.join('\n\n');
}
