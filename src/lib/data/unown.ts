import type { UnownDex, UnownSection } from '../types';

export interface UnownForm {
	/** Canonical id used in saved data. */
	id: string;
	/** Character shown under the sprite. */
	letter: string;
	name: string;
	sprite: string;
}

const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(
	(letter): UnownForm => ({
		id: letter.toLowerCase(),
		letter,
		name: `Unown ${letter}`,
		sprite: `${SPRITE_BASE}201${letter === 'A' ? '' : `-${letter.toLowerCase()}`}.png`
	})
);

/** All 28 Unown forms: A–Z plus ! and ?. */
export const UNOWN_FORMS: UnownForm[] = [
	...LETTERS,
	{ id: 'exclamation', letter: '!', name: 'Unown !', sprite: `${SPRITE_BASE}201-exclamation.png` },
	{ id: 'question', letter: '?', name: 'Unown ?', sprite: `${SPRITE_BASE}201-question.png` }
];

const FORM_INDEX = new Map(UNOWN_FORMS.map((form, index) => [form.id, index]));
const FORM_BY_ID = new Map(UNOWN_FORMS.map((form) => [form.id, form]));

export function isUnownFormId(value: string): boolean {
	return FORM_BY_ID.has(value);
}

export function unownForm(id: string): UnownForm | undefined {
	return FORM_BY_ID.get(id);
}

/** A–Z, then ! and ? regardless of the order forms were added. */
export function sortUnownEntries<T extends { form: string }>(entries: T[]): T[] {
	const order = (form: string) => FORM_INDEX.get(form) ?? Number.MAX_SAFE_INTEGER;
	return [...entries].sort((a, b) => order(a.form) - order(b.form));
}

export interface UnownCounts {
	total: number;
	caught: number;
}

export function emptyUnownCounts(): UnownCounts {
	return { total: 0, caught: 0 };
}

export function unownSectionCounts(section: UnownSection): UnownCounts {
	const counts = emptyUnownCounts();
	for (const entry of section.entries) {
		counts.total += 1;
		if (entry.caught) counts.caught += 1;
	}
	return counts;
}

export function unownDexCounts(dex: UnownDex): UnownCounts {
	const counts = emptyUnownCounts();
	for (const section of dex.sections) {
		const sectionCounts = unownSectionCounts(section);
		counts.total += sectionCounts.total;
		counts.caught += sectionCounts.caught;
	}
	return counts;
}

export function unownPercent(counts: UnownCounts): number {
	if (counts.total === 0) return 0;
	return Math.round((counts.caught / counts.total) * 1000) / 10;
}

export function isUnownSectionComplete(section: UnownSection): boolean {
	return section.entries.length > 0 && section.entries.every((entry) => entry.caught);
}

/** Forms already assigned to any Unown stage; each form is tracked only once. */
export function unownTrackedForms(dex: UnownDex): Set<string> {
	const forms = new Set<string>();
	for (const section of dex.sections) {
		for (const entry of section.entries) forms.add(entry.form);
	}
	return forms;
}
