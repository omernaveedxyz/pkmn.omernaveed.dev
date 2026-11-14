const GENERATION_ACCENTS: Record<number, string> = {
	0: '#f59e0b', // example generation
	1: '#ef4444', // red / blue / yellow
	2: '#ca8a04', // gold / silver / crystal
	3: '#10b981', // ruby / sapphire / emerald
	4: '#3b82f6', // diamond / pearl / platinum
	5: '#64748b', // black / white
	6: '#ec4899', // x / y
	7: '#f97316', // sun / moon
	8: '#0ea5e9', // sword / shield
	9: '#dc2626' // scarlet / violet
};

export function genAccent(number: number): string {
	return GENERATION_ACCENTS[number] ?? '#8b5cf6';
}

/** Pokédex sprite for a game title, served from the public PokeAPI sprite CDN. */
const SPRITES: Array<[RegExp, number]> = [
	[/let'?s go,? pikachu/i, 25],
	[/let'?s go,? eevee/i, 133],
	[/stadium/i, 68],
	[/fire ?red/i, 6],
	[/leaf ?green/i, 9],
	[/heart ?gold/i, 250],
	[/soul ?silver/i, 249],
	[/omega ?ruby/i, 257],
	[/alpha ?sapphire/i, 260],
	[/ultra ?sun/i, 800],
	[/ultra ?moon/i, 800],
	[/black ?2/i, 646],
	[/white ?2/i, 646],
	[/black/i, 643],
	[/white/i, 644],
	[/ruby/i, 257],
	[/sapphire/i, 260],
	[/emerald/i, 254],
	[/diamond/i, 483],
	[/pearl/i, 484],
	[/platinum/i, 487],
	[/gold/i, 250],
	[/silver/i, 249],
	[/crystal/i, 245],
	[/yellow/i, 25],
	[/blue/i, 9],
	[/green/i, 3],
	[/red/i, 6],
	[/sun/i, 791],
	[/moon/i, 792],
	[/sword/i, 888],
	[/shield/i, 889],
	[/legends:? arceus/i, 493],
	[/scarlet/i, 1007],
	[/violet/i, 1008],
	[/^x$/i, 716],
	[/^y$/i, 717]
];

export function gameSprite(title: string): string | null {
	for (const [pattern, dex] of SPRITES) {
		if (pattern.test(title)) {
			return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
		}
	}
	return null;
}
