/**
 * Generates `src/lib/data/pokedex.json` — national dex number + display name for
 * every Pokémon species. Run once (or when a new generation is released):
 *
 *   node scripts/build-pokedex.mjs
 *
 * Committed output; the app never calls PokeAPI for names.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const OUT_FILE = path.resolve('src/lib/data/pokedex.json');

// Species names that the default "capitalize each hyphen-separated word" rule
// would get wrong (accents, punctuation, canonical spelling).
/** @type {Record<string, string>} */
const OVERRIDES = {
	'nidoran-f': 'Nidoran♀',
	'nidoran-m': 'Nidoran♂',
	'mr-mime': 'Mr. Mime',
	'mime-jr': 'Mime Jr.',
	'mr-rime': 'Mr. Rime',
	farfetchd: "Farfetch'd",
	sirfetchd: "Sirfetch'd",
	'ho-oh': 'Ho-Oh',
	'porygon-z': 'Porygon-Z',
	'type-null': 'Type: Null',
	'jangmo-o': 'Jangmo-o',
	'hakamo-o': 'Hakamo-o',
	'kommo-o': 'Kommo-o',
	flabebe: 'Flabébé',
	'wo-chien': 'Wo-Chien',
	'chien-pao': 'Chien-Pao',
	'ting-lu': 'Ting-Lu',
	'chi-yu': 'Chi-Yu'
};

/** @param {string} slug */
function toDisplayName(slug) {
	if (OVERRIDES[slug]) return OVERRIDES[slug];
	return slug
		.split('-')
		.filter(Boolean)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ');
}

const response = await fetch(
	'https://pokeapi.co/api/v2/pokemon-species?limit=100000&offset=0'
);
if (!response.ok) {
	throw new Error(`PokeAPI request failed: ${response.status} ${response.statusText}`);
}
const payload = await response.json();
const results = payload.results ?? [];
const count = payload.count ?? 0;

if (!Array.isArray(results) || results.length !== count) {
	throw new Error(`Unexpected PokeAPI payload: count=${count}, results=${results.length}`);
}
if (count < 1025) {
	throw new Error(`Expected at least 1025 species, got ${count}`);
}

const species = results.map((entry, index) => ({
	dex: index + 1,
	name: toDisplayName(entry.name)
}));

mkdirSync(path.dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, `${JSON.stringify(species)}\n`);

console.log(`Wrote ${species.length} species to ${path.relative(process.cwd(), OUT_FILE)}`);
const first = species[0];
const last = species[species.length - 1];
console.log(`  first: ${first?.name} (#${first?.dex})`);
console.log(`  last:  ${last?.name} (#${last?.dex})`);
