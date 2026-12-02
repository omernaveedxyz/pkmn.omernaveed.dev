/** Lightweight team helpers that must not pull the full team dataset. */
export const TEAM_GENERATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const REGIONS: Record<number, string> = {
	1: 'Kanto',
	2: 'Johto',
	3: 'Hoenn',
	4: 'Sinnoh',
	5: 'Unova',
	6: 'Kalos',
	7: 'Alola',
	8: 'Galar',
	9: 'Paldea'
};

export function isTeamGeneration(value: number): boolean {
	return Number.isInteger(value) && value >= 1 && value <= 9;
}

/** "Gen 3 · Hoenn" */
export function teamGenerationLabel(generation: number): string {
	const region = REGIONS[generation];
	return region ? `Gen ${generation} · ${region}` : `Gen ${generation}`;
}

/**
 * Sprite directory on the Pokémon Showdown CDN. Gens 1–5 use their in-game
 * sprites, Gens 6–7 the 3DS-era renders, and Gens 8–9 the HOME renders.
 */
export function teamSpriteDir(generation: number): string {
	if (generation <= 5) return `gen${generation}`;
	if (generation <= 7) return 'dex';
	return 'home-centered';
}

export function teamSpriteUrl(generation: number, sprite: string): string {
	const safe = sprite.replace(/[^a-z0-9-]/gi, '');
	return `https://play.pokemonshowdown.com/sprites/${teamSpriteDir(generation)}/${safe}.png`;
}

/** Modern sprite used as a fallback when a generation sprite is missing. */
export function teamSpriteFallbackUrl(dex: number): string {
	return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
}
