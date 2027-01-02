/**
 * The example template: one finished generation and one in progress, showing
 * every tracker feature. It is invented demo data and contains nothing personal.
 *
 * Every id starts with `example-`, so the template can be recognised, reloaded
 * and cleared out again without touching the user's own entries.
 */
import type {
	AppData,
	ChangelogEntry,
	ChecklistItem,
	Game,
	Generation,
	ItemState,
	Memory,
	OakEntry,
	OakSection,
	OakStatus,
	Reference,
	Team,
	TeamSlot,
	UnownSection
} from '../types';
import { SCHEMA_VERSION } from '../types';
import { todayISO } from './dates';
import type { ExampleArt } from './example-media';

const PREFIX = 'example-';

export const EXAMPLE_GENERATION_NAMES = ['Example Generation', 'Example Generation II'];

export const EXAMPLE_RULES = `**This is an example challenge definition.** Edit it on this page to describe your own.

## Defining the challenge

- Finish the story and post-game of every mainline game.
- Complete a co-op Professor Oak's Challenge in one version.
- Play extra and other-language releases as Nuzlockes.

## What counts

Items marked *deferred* are skipped on purpose and do not count against completion.`;

export function isExampleId(id: string): boolean {
	return id.startsWith(PREFIX);
}

/** Picture drawn for each example memory, keyed by memory id. */
export const EXAMPLE_ART = new Map<string, ExampleArt>();

/** ISO date `days` before today, so the template always looks recent. */
function daysAgo(days: number): string {
	const date = new Date(`${todayISO()}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() - days);
	return date.toISOString().slice(0, 10);
}

interface ItemSpec {
	label: string;
	/** Days ago it was completed; implies `done`. */
	done?: number | true;
	deferred?: boolean;
	playtime?: number;
	url?: string;
	note?: string;
	children?: ItemSpec[];
}

function items(key: string, specs: ItemSpec[]): ChecklistItem[] {
	return specs.map((spec, index) => {
		const id = `${key}-${index + 1}`;
		const state: ItemState = spec.deferred ? 'deferred' : spec.done !== undefined ? 'done' : 'todo';
		return {
			id,
			label: spec.label,
			state,
			...(typeof spec.done === 'number' ? { completedAt: daysAgo(spec.done) } : {}),
			...(spec.playtime !== undefined ? { playtimeAtCompletion: spec.playtime } : {}),
			...(spec.url ? { url: spec.url } : {}),
			...(spec.note ? { note: spec.note } : {}),
			children: items(id, spec.children ?? [])
		};
	});
}

function references(key: string, links: [label: string, url: string, note?: string][]): Reference[] {
	return links.map(([label, url, note], index) => ({
		id: `${key}-ref-${index + 1}`,
		label,
		url,
		...(note ? { note } : {})
	}));
}

function memories(key: string, list: [caption: string, days: number, art: ExampleArt][]): Memory[] {
	return list.map(([caption, days, art], index) => {
		const id = `${key}-memory-${index + 1}`;
		EXAMPLE_ART.set(id, art);
		const date = daysAgo(days);
		return { id, caption, date, createdAt: `${date}T12:00:00.000Z`, mimeType: 'image/webp' };
	});
}

type EntrySpec = [dex: number, name: string, status?: OakStatus, games?: string[]];

function oakSection(key: string, name: string, entries: EntrySpec[]): OakSection {
	return {
		id: key,
		name,
		entries: entries.map(
			([dex, entryName, status = 'caught', gameIds = []]): OakEntry => ({
				id: `${key}-${dex}`,
				dex,
				name: entryName,
				status,
				gameIds
			})
		)
	};
}

function unownSection(key: string, name: string, forms: string, caught: string): UnownSection {
	return {
		id: key,
		name,
		entries: [...forms].map((form) => ({
			id: `${key}-${form}`,
			form,
			caught: caught.includes(form)
		}))
	};
}

function slot(
	dex: number,
	name: string,
	moves: string[],
	extra: Partial<TeamSlot> = {}
): TeamSlot {
	const speciesId = name.toLowerCase().replace(/[^a-z0-9]/g, '');
	return { speciesId, dex, name, sprite: speciesId, moves, ...extra };
}

const bulbapedia = (page: string) => `https://bulbapedia.bulbagarden.net/wiki/${page}`;

/** Changelog entries for every dated item, worded the way the tracker logs them. */
function itemLog(game: Game, list: ChecklistItem[] = game.checklist): ChangelogEntry[] {
	return list.flatMap((item) => [
		...(item.completedAt
			? [
					{
						id: `${item.id}-log`,
						date: item.completedAt,
						text: `Completed ${item.label} in ${game.title}`,
						auto: true,
						itemId: item.id,
						gameId: game.id
					}
				]
			: []),
		...itemLog(game, item.children)
	]);
}

function kanto(): Generation {
	const red = 'example-red';
	const blue = 'example-blue';
	const stadium = 'example-stadium';
	const yellow = 'example-yellow';
	const blueJpn = 'example-blue-jpn';

	return {
		id: 'example-gen-1',
		number: 0,
		name: EXAMPLE_GENERATION_NAMES[0],
		startDate: daysAgo(130),
		endDate: daysAgo(40),
		hardware: [
			'Two handhelds and a link cable for trades',
			'A home console and Transfer Pak for Stadium'
		],
		notes: [
			'**This is an example** of a finished generation. Delete it whenever you like.',
			'Games in different **languages** cannot trade with each other, so keep that in mind when planning a living dex.'
		],
		references: references('example-gen-1', [
			['Kanto Pokédex', 'https://www.serebii.net/pokedex/'],
			['Generation I overview', bulbapedia('Generation_I')]
		]),
		games: [
			{
				id: red,
				order: 1,
				title: 'Pokémon Red Version',
				language: 'ENG',
				role: 'Professor Oak Challenge',
				goal: "Complete a co-op Professor Oak's Challenge living dex",
				goalUrl: bulbapedia("Professor_Oak's_Challenge"),
				totalPlaytime: 6720,
				checklist: items(red, [
					{ label: 'Pre-Badge 1 (Caught 29)', done: 128, playtime: 3240 },
					{ label: 'Pre-Badge 2 (Caught 65)', done: 121, playtime: 4440 },
					{ label: 'Pre-Badge 3 (Caught 133)', done: 109, playtime: 6270 },
					{
						label: 'Hall of Fame',
						done: 96,
						playtime: 6720,
						children: [
							{ label: 'Defeat the Elite Four', done: 97 },
							{ label: 'Defeat the Champion', done: 96 }
						]
					}
				]),
				references: references(red, [
					['Walkthrough', bulbapedia('Walkthrough:Pok%C3%A9mon_Red_and_Blue')],
					['Nintendo Power strategy guide', 'https://archive.org/details/NintendoPower1998PokemonRedBlue']
				]),
				memories: memories(red, [
					['Chose a starter', 130, 'ball'],
					['First badge', 128, 'badge'],
					['Hall of Fame', 96, 'trophy']
				])
			},
			{
				id: blue,
				order: 2,
				title: 'Pokémon Blue Version',
				language: 'ENG',
				role: 'Cheats',
				goal: 'Try the well-known glitches and exploits',
				totalPlaytime: 390,
				checklist: items(blue, [
					{ label: 'MissingNo. item duplication', done: 88, url: bulbapedia('MissingNo.') },
					{ label: 'Mew glitch', done: 87, url: bulbapedia('Mew_glitch') },
					{ label: 'Brock Through Walls', done: 86 },
					{ label: 'Any% speedrun route', deferred: true, note: 'Saved for another day.' }
				]),
				references: references(blue, [['List of glitches', bulbapedia('List_of_glitches_in_Generation_I')]]),
				memories: memories(blue, [['MissingNo. appears', 88, 'star']])
			},
			{
				id: stadium,
				order: 3,
				title: 'Pokémon Stadium',
				language: 'ENG',
				role: 'Extra',
				goal: '100% Pokémon Stadium',
				totalPlaytime: 3000,
				checklist: items(stadium, [
					{
						label: 'Round 1',
						done: true,
						children: [
							{ label: 'Pika Cup', done: 72 },
							{ label: 'Petite Cup', done: 70 },
							{
								label: 'Poké Cup',
								done: true,
								children: [
									{ label: 'Poké Ball', done: 68 },
									{ label: 'Great Ball', done: 67 },
									{ label: 'Ultra Ball', done: 66 },
									{ label: 'Master Ball', done: 65 }
								]
							},
							{ label: 'Gym Leader Castle', done: 62 }
						]
					},
					{
						label: 'Round 2',
						done: true,
						children: [
							{ label: 'All cups', done: 55 },
							{ label: 'Gym Leader Castle', done: 52 },
							{ label: 'Defeat Mewtwo', done: 50 }
						]
					}
				]),
				references: references(stadium, [
					['Pokémon Stadium', bulbapedia('Pok%C3%A9mon_Stadium')],
					["Official player's guide", 'https://archive.org/details/pokemon-stadium-nintendo-power']
				]),
				memories: memories(stadium, [['Round 2 cleared', 50, 'trophy']])
			},
			{
				id: yellow,
				order: 4,
				title: 'Pokémon Yellow Version',
				language: 'ENG',
				role: 'Playthrough',
				goal: 'Casual playthrough',
				totalPlaytime: 1740,
				checklist: items(yellow, [
					{ label: 'Get all eight gym badges', done: 60 },
					{ label: 'Collect all three Kanto starters', done: 58 },
					{ label: 'Earn the Pokédex diploma', done: 45 }
				]),
				references: references(yellow, [['Walkthrough', bulbapedia('Walkthrough:Pok%C3%A9mon_Yellow')]]),
				memories: memories(yellow, [['Surfing minigame', 57, 'wave']])
			},
			{
				id: blueJpn,
				order: 5,
				title: 'Pokémon Blue Version (JPN)',
				language: 'JPN',
				role: 'Nuzlocke',
				goal: 'Finish a hardcore Nuzlocke',
				totalPlaytime: 2400,
				checklist: items(blueJpn, [
					{ label: 'Beat the Elite Four', done: 42, note: 'Lost two team members on the way.' },
					{ label: 'Catch the version exclusives', done: 40 }
				]),
				references: references(blueJpn, [
					['Nuzlocke rules', bulbapedia('Nuzlocke_Challenge')],
					['About the Japanese release', bulbapedia('Pok%C3%A9mon_Blue_Version_(Japanese)')]
				]),
				memories: memories(blueJpn, [['The run survived', 42, 'badge']])
			}
		],
		oak: {
			sections: [
				oakSection('example-oak-1', 'Pre-Badge 1', [
					[1, 'Bulbasaur', 'caught', [red]],
					[4, 'Charmander', 'caught', [red]],
					[7, 'Squirtle', 'caught', [red]],
					[10, 'Caterpie', 'caught', [red]],
					[13, 'Weedle', 'caught', [blue]],
					[16, 'Pidgey', 'caught', [red, blue]],
					[19, 'Rattata'],
					[25, 'Pikachu', 'caught', [red]]
				]),
				oakSection('example-oak-2', 'Pre-Badge 2', [
					[21, 'Spearow'],
					[23, 'Ekans', 'caught', [red]],
					[27, 'Sandshrew', 'caught', [blue]],
					[35, 'Clefairy'],
					[39, 'Jigglypuff'],
					[41, 'Zubat'],
					[74, 'Geodude'],
					[129, 'Magikarp']
				])
			]
		}
	};
}

function johto(): Generation {
	const crystal = 'example-crystal';
	const silver = 'example-silver';
	const gold = 'example-gold';

	return {
		id: 'example-gen-2',
		number: 0,
		name: EXAMPLE_GENERATION_NAMES[1],
		startDate: daysAgo(30),
		hardware: ['A handheld with a real-time clock', 'A link cable and second handheld'],
		notes: ['**This is an example** of a generation that is still in progress.'],
		references: references('example-gen-2', [
			['Johto Pokédex', 'https://www.serebii.net/pokedex-gs/'],
			['Generation II overview', bulbapedia('Generation_II')]
		]),
		games: [
			{
				id: crystal,
				order: 1,
				title: 'Pokémon Crystal Version',
				language: 'ENG',
				role: 'Playthrough',
				goal: 'See everything the third version adds',
				checklist: items(crystal, [
					{ label: 'Pre-Badge 1 (Caught 10)', done: 24, playtime: 320 },
					{
						label: 'Badge 1',
						done: true,
						children: [
							{ label: 'Defeat the gym trainers', done: 23 },
							{ label: 'Defeat the gym leader', done: 22 }
						]
					},
					{
						label: 'Collect every item in the region',
						url: bulbapedia('Walkthrough:Pok%C3%A9mon_Crystal')
					},
					{ label: 'Optional side quest', deferred: true },
					{
						label: 'Obtain all Odd Egg Pokémon',
						url: 'https://www.serebii.net/crystal/odd_egg.shtml',
						children: [
							{ label: 'Pichu', done: 12 },
							{ label: 'Cleffa' },
							{ label: 'Igglybuff' }
						]
					}
				]),
				totalPlaytime: 900,
				references: references(crystal, [
					['Walkthrough', bulbapedia('Walkthrough:Pok%C3%A9mon_Crystal')],
					[
						'Time-reset passcode generator',
						'https://bluemoonfalls.com/pages/tools/time-passcode-generator',
						'For changing the in-game clock.'
					]
				]),
				memories: memories(crystal, [
					['A new journey', 30, 'ball'],
					['Hatched an egg', 12, 'egg']
				])
			},
			{
				id: silver,
				order: 2,
				title: 'Pokémon Silver Version',
				language: 'ENG',
				role: 'Professor Oak Challenge',
				goal: 'Catch everything available before each badge',
				icon: {
					kind: 'url',
					value: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/249.png'
				},
				checklist: items(silver, [
					{ label: 'Pre-Badge 1 (Caught 27)', done: 16, playtime: 1250 },
					{ label: 'Pre-Badge 2 (Caught 41)' },
					{ label: 'Pre-Badge 3 (Caught 72)' }
				]),
				totalPlaytime: 1600,
				references: references(silver, [
					['Walkthrough', bulbapedia('Walkthrough:Pok%C3%A9mon_Gold_and_Silver')]
				]),
				memories: memories(silver, [['First section complete', 16, 'badge']])
			},
			{
				id: gold,
				order: 3,
				title: 'Pokémon Gold Version',
				language: 'ENG',
				role: 'Nuzlocke',
				goal: 'Beat Red without breaking the rules',
				checklist: items(gold, [
					{ label: 'Beat the Elite Four' },
					{
						label: 'Get all in-game trade and gift Pokémon',
						children: [{ label: 'Eevee from Bill', done: 8 }, { label: 'Kenya the Spearow' }]
					},
					{ label: 'Finish the post-game' }
				]),
				references: references(gold, [['Nuzlocke rules', bulbapedia('Nuzlocke_Challenge')]]),
				memories: []
			}
		],
		oak: {
			sections: [
				oakSection('example-oak-3', 'Pre-Badge 1', [
					[152, 'Chikorita', 'caught', [silver]],
					[155, 'Cyndaquil', 'caught', [silver]],
					[158, 'Totodile', 'caught', [silver]],
					[161, 'Sentret'],
					[163, 'Hoothoot'],
					[165, 'Ledyba', 'caught', [silver]]
				]),
				oakSection('example-oak-4', 'Pre-Badge 2', [
					[179, 'Mareep', 'caught', [silver, crystal]],
					[180, 'Flaaffy', 'evolve', [silver]],
					[187, 'Hoppip', 'todo', [silver]],
					[194, 'Wooper', 'todo', [silver]],
					[201, 'Unown', 'caught', [silver]],
					[204, 'Pineco', 'todo', [crystal]]
				])
			]
		},
		unown: {
			sections: [
				unownSection('example-unown-1', 'Puzzle #1 - Kabuto', 'abcdefghij', 'abcdefghij'),
				unownSection('example-unown-2', 'Puzzle #2 - Omanyte', 'klmnopqr', 'kmp'),
				unownSection('example-unown-3', 'Puzzle #3 - Aerodactyl', 'stuvw', '')
			]
		}
	};
}

function teams(): Team[] {
	const team = (
		id: string,
		title: string,
		generation: number,
		days: number,
		gameIds: string[],
		slots: (TeamSlot | null)[],
		notes: string
	): Team => {
		const stamp = `${daysAgo(days)}T12:00:00.000Z`;
		return { id, title, generation, gameIds, slots, notes, createdAt: stamp, updatedAt: stamp };
	};

	return [
		team(
			'example-team-1',
			'Yellow Playthrough (Example)',
			1,
			45,
			['example-yellow'],
			[
				slot(25, 'Pikachu', ['thunderbolt', 'thunderwave', 'quickattack', 'slam']),
				slot(3, 'Venusaur', ['razorleaf', 'sleeppowder', 'leechseed', 'bodyslam']),
				slot(6, 'Charizard', ['flamethrower', 'slash', 'earthquake', 'fly']),
				slot(9, 'Blastoise', ['surf', 'icebeam', 'bodyslam', 'strength']),
				slot(65, 'Alakazam', ['psychic', 'recover', 'thunderwave', 'reflect']),
				slot(143, 'Snorlax', ['bodyslam', 'rest', 'earthquake', 'hyperbeam'])
			],
			'The team that earned the diploma.'
		),
		team(
			'example-team-2',
			'Crystal Playthrough (Example)',
			2,
			5,
			['example-crystal'],
			[
				slot(160, 'Feraligatr', ['surf', 'icepunch', 'slash', 'bite'], { item: 'mysticwater' }),
				slot(181, 'Ampharos', ['thunderpunch', 'firepunch', 'thunderwave'], { item: 'magnet' }),
				slot(196, 'Espeon', ['psychic', 'bite', 'morningsun'], { item: 'leftovers' }),
				slot(169, 'Crobat', ['fly', 'bite', 'confuseray']),
				null,
				null
			],
			'Two slots still open.'
		)
	];
}

export function exampleData(): AppData {
	const generations = [kanto(), johto()];
	const games = generations.flatMap((generation) => generation.games);

	const sectionLog = generations.flatMap((generation) =>
		(generation.oak?.sections ?? [])
			.filter((section) => section.entries.every((entry) => entry.status === 'caught'))
			.map(
				(section, index): ChangelogEntry => ({
					id: `${section.id}-log`,
					date: daysAgo(generation.endDate ? 128 - index * 7 : 20),
					text: `Completed ${section.name} of the Professor Oak Challenge in ${generation.name}`,
					auto: true,
					generationId: generation.id,
					oakSectionId: section.id
				})
			)
	);
	const unownLog: ChangelogEntry = {
		id: 'example-unown-1-log',
		date: daysAgo(6),
		text: `Completed Puzzle #1 - Kabuto of the Unown Dex in ${EXAMPLE_GENERATION_NAMES[1]}`,
		auto: true,
		generationId: 'example-gen-2',
		unownSectionId: 'example-unown-1'
	};
	const manual = (id: string, days: number, text: string): ChangelogEntry => ({
		id: `example-note-${id}`,
		date: daysAgo(days),
		text
	});

	return {
		schemaVersion: SCHEMA_VERSION,
		rules: EXAMPLE_RULES,
		generations,
		changelog: [
			...games.flatMap((game) => itemLog(game)),
			...sectionLog,
			unownLog,
			manual('1', 40, 'Finished the first example generation. On to Johto!'),
			manual('2', 25, 'Set up the second handheld for link trades'),
			manual(
				'3',
				0,
				'Loaded the example template. Delete the example generations when you are ready to start your own journey.'
			)
		],
		teams: teams()
	};
}

/** Removes template entries left behind once example generations are deleted. */
export function pruneExample(data: AppData): void {
	const gameIds = new Set(
		data.generations.flatMap((generation) => generation.games.map((game) => game.id))
	);
	const generationIds = new Set(data.generations.map((generation) => generation.id));
	const anyExample = data.generations.some((generation) => isExampleId(generation.id));

	data.teams = data.teams.filter(
		(team) => !isExampleId(team.id) || team.gameIds.some((id) => gameIds.has(id))
	);
	data.changelog = data.changelog.filter((entry) => {
		if (!isExampleId(entry.id)) return true;
		if (entry.gameId) return gameIds.has(entry.gameId);
		if (entry.generationId) return generationIds.has(entry.generationId);
		return anyExample;
	});
	if (!anyExample && data.rules === EXAMPLE_RULES) data.rules = '';
}
