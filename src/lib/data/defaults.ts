import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	Reference,
	Team
} from '../types';
import { SCHEMA_VERSION } from '../types';
import { todayISO } from './dates';
import { uid } from './ids';

export function emptyData(): AppData {
	return { schemaVersion: SCHEMA_VERSION, rules: '', generations: [], changelog: [], teams: [] };
}

export function createGeneration(partial: Partial<Generation> = {}): Generation {
	return {
		id: uid(),
		number: 1,
		name: 'Generation 1',
		hardware: [],
		notes: [],
		references: [],
		games: [],
		...partial
	};
}

export function createGame(partial: Partial<Game> = {}): Game {
	return {
		id: uid(),
		order: 1,
		title: 'New Game',
		language: 'ENG',
		role: 'Traditional playthrough',
		goal: '',
		totalPlaytime: undefined,
		checklist: [],
		references: [],
		memories: [],
		...partial
	};
}

export function createItem(partial: Partial<ChecklistItem> = {}): ChecklistItem {
	return {
		id: uid(),
		label: 'New item',
		state: 'todo',
		children: [],
		...partial
	};
}

export function createReference(partial: Partial<Reference> = {}): Reference {
	return { id: uid(), label: 'New reference', url: '', ...partial };
}

export function createChangelogEntry(partial: Partial<ChangelogEntry> = {}): ChangelogEntry {
	return { id: uid(), date: todayISO(), text: '', ...partial };
}

/**
 * A small, clearly-labelled demo generation that shows how the tracker is
 * structured. It contains no personal data and is deletable in one click.
 */
export function exampleData(): AppData {
	const today = todayISO();
	const genId = uid();
	const gameA = uid();
	const gameB = uid();

	const preBadge = uid();
	const badgeGroup = uid();
	const badgeTrainers = uid();
	const badgeLeader = uid();
	const tradesGroup = uid();
	const tradeMime = uid();
	const tradeNidoran = uid();

	return {
		schemaVersion: SCHEMA_VERSION,
		rules: '',
		generations: [
			{
				id: genId,
				number: 0,
				name: 'Example Generation',
				startDate: '2026-01-01',
				endDate: '2026-02-01',
				hardware: ['Example hardware — e.g. a handheld and a link cable'],
				notes: [
					'**This is an example.** It shows how a generation, its games, checklists and changelog fit together. Delete it whenever you like.'
				],
				references: [
					{
						id: uid(),
						label: 'Example external guide',
						url: 'https://bulbapedia.bulbagarden.net/'
					}
				],
				games: [
					{
						id: gameA,
						order: 1,
						title: 'Example Game A',
						language: 'ENG',
						role: 'Professor Oak Co-Op (main)',
						goal: 'Example goal — describe what finishing this game means for your challenge.',
						totalPlaytime: 420,
						checklist: [
							{
								id: preBadge,
								label: 'Pre-Badge 1 (Caught 10)',
								state: 'done',
								completedAt: today,
								playtimeAtCompletion: 320,
								children: []
							},
							{
								id: badgeGroup,
								label: 'Badge 1',
								state: 'done',
								children: [
									{ id: badgeTrainers, label: 'Defeat the gym trainers', state: 'done', children: [] },
									{ id: badgeLeader, label: 'Defeat the gym leader', state: 'done', children: [] }
								]
							},
							{
								id: uid(),
								label: 'Collect every item in the region',
								state: 'todo',
								url: 'https://bulbapedia.bulbagarden.net/',
								children: []
							},
							{
								id: uid(),
								label: 'Optional side quest',
								state: 'deferred',
								children: []
							}
						],
						references: [
							{
								id: uid(),
								label: 'Example video guide',
								url: 'https://www.youtube.com/'
							}
						],
						memories: []
					},
					{
						id: gameB,
						order: 2,
						title: 'Example Game B',
						language: 'JPN',
						role: 'Nuzlocke',
						goal: 'Example second game — note the language tag and the role chip.',
						checklist: [
							{ id: uid(), label: 'Beat the Elite Four', state: 'todo', children: [] },
							{
								id: tradesGroup,
								label: 'Get all unique in-game trade and gift Pokémon',
								state: 'todo',
								children: [
									{ id: tradeMime, label: 'Route 2: Mr. Mime', state: 'done', completedAt: today, children: [] },
									{ id: tradeNidoran, label: 'Route 5: Nidoran', state: 'todo', children: [] }
								]
							},
							{ id: uid(), label: 'Finish the post-game', state: 'todo', children: [] }
						],
						references: [],
						memories: []
					}
				],
				oak: {
					sections: [
						{
							id: uid(),
							name: 'Pre-Badge 1 (Example)',
							entries: [
								{ id: uid(), dex: 1, name: 'Bulbasaur', status: 'caught', gameIds: [gameA] },
								{ id: uid(), dex: 4, name: 'Charmander', status: 'todo', gameIds: [gameA] },
								{ id: uid(), dex: 7, name: 'Squirtle', status: 'evolve', gameIds: [gameB] }
							]
						}
					]
				}
			}
		],
		changelog: [
			{
				id: uid(),
				date: today,
				text: 'Completed Pre-Badge 1 (Caught 10) in Example Game A',
				auto: true,
				itemId: preBadge,
				gameId: gameA
			},
			{
				id: uid(),
				date: today,
				text: 'Completed Route 2: Mr. Mime in Example Game B',
				auto: true,
				itemId: tradeMime,
				gameId: gameB
			},
			{
				id: uid(),
				date: today,
				text: 'Loaded the example template. Delete it when you are ready to start your own journey.'
			}
		],
		teams: []
	};
}

export function createTeam(partial: Partial<Team> = {}): Team {
	const now = new Date().toISOString();
	return {
		id: uid(),
		title: 'New team',
		generation: 1,
		slots: Array.from({ length: 6 }, () => null),
		gameIds: [],
		createdAt: now,
		updatedAt: now,
		...partial
	};
}
