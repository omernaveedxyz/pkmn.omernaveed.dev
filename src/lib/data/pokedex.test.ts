import { describe, expect, it } from 'vitest';
import { POKEDEX, resolvePokemon, searchPokedex, spriteUrl } from './pokedex';

describe('pokedex dataset', () => {
	it('contains the full national dex', () => {
		expect(POKEDEX.length).toBeGreaterThanOrEqual(1025);
		expect(POKEDEX[0]).toEqual({ dex: 1, name: 'Bulbasaur' });
		expect(POKEDEX.at(-1)?.dex).toBe(POKEDEX.length);
	});

	it('resolves names case-insensitively and by dex number', () => {
		expect(resolvePokemon('bulbasaur')).toEqual({ dex: 1, name: 'Bulbasaur' });
		expect(resolvePokemon('Mr. Mime')).toEqual({ dex: 122, name: 'Mr. Mime' });
		expect(resolvePokemon('25')).toEqual({ dex: 25, name: 'Pikachu' });
		expect(resolvePokemon('not a pokemon')).toBeNull();
		expect(resolvePokemon('')).toBeNull();
	});

	it('searches by prefix before substring and jumps to an exact dex', () => {
		const results = searchPokedex('char');
		expect(results[0].name).toBe('Charmander');
		expect(results.some((entry) => entry.name === 'Charizard')).toBe(true);

		expect(searchPokedex('1')).toEqual([{ dex: 1, name: 'Bulbasaur' }]);
		expect(searchPokedex('').length).toBe(30);
	});

	it('builds sprite URLs from the PokeAPI CDN', () => {
		expect(spriteUrl(25)).toBe(
			'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png'
		);
	});
});
