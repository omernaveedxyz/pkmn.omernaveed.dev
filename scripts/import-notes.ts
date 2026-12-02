/**
 * One-time importer: turns the Apple Notes exports in `sample/` into a tracker
 * backup (`data-backup/gen1.json`). The output stays local — it is gitignored
 * and is loaded through the app's Import button.
 *
 * Usage: npm run import:notes [-- <sample-dir>]
 *
 * Optional: fill in `data-backup/links.json` with Google Drive links for the
 * attachment files before running (a template is generated on first run).
 */
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
	AppData,
	ChecklistItem,
	ChangelogEntry,
	Game,
	Generation,
	Reference
} from '../src/lib/types';
import { SCHEMA_VERSION } from '../src/lib/types';
import { uid } from '../src/lib/data/ids';

// --------------------------------------------------------------------- helpers

const STOPWORDS = new Set([
	'in', 'of', 'the', 'and', 'to', 'a', 'an', 'for', 'on', 'with', 'using', 'from', 'by', 'or',
	'at', 'all', 'its', 'is', 'was', 'were', 'as', 'it', 'this', 'that', 'these', 'those',
	'pokemon', 'version', 'challenge', 'professor', 'oak', 'generation', 'completed'
]);

function normalize(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

function tokensOf(value: string): string[] {
	return normalize(value)
		.split(' ')
		.filter((token) => token && !STOPWORDS.has(token) && (token.length > 1 || /^\d$/.test(token)));
}

function tokenMatches(a: string, b: string): boolean {
	if (a === b) return true;
	return a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a));
}

function scoreTokens(entryTokens: string[], pathTokens: string[]): number {
	if (!entryTokens.length || !pathTokens.length) return 0;
	let overlap = 0;
	for (const entryToken of entryTokens) {
		if (pathTokens.some((pathToken) => tokenMatches(entryToken, pathToken))) overlap += 1;
	}
	return (2 * overlap) / (entryTokens.length + pathTokens.length);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sectionsOf(content: string): Map<string, string[]> {
	const map = new Map<string, string[]>();
	let current: string | null = null;
	for (const line of content.split(/\r?\n/)) {
		const heading = /^##\s+(.*)$/.exec(line);
		if (heading) {
			current = heading[1].trim().toLowerCase();
			map.set(current, []);
			continue;
		}
		if (current) map.get(current)!.push(line);
	}
	return map;
}

function bullets(lines: string[] | undefined): string[] {
	return (lines ?? [])
		.filter((line) => /^\s*[-*]\s+/.test(line))
		.map((line) => line.replace(/^\s*[-*]\s+/, '').replace(/\s{2,}$/, '').trim())
		.filter(Boolean);
}

function extractLinks(lines: string[] | undefined): Array<{ label: string; url: string }> {
	const links: Array<{ label: string; url: string }> = [];
	for (const line of lines ?? []) {
		for (const link of parseMarkdownLinks(line)) links.push({ label: link.label, url: link.url });
	}
	return links;
}

/** Markdown links whose URLs contain balanced parentheses (e.g. Bulbapedia pages). */
function parseMarkdownLinks(
	text: string
): Array<{ label: string; url: string; raw: string }> {
	const links: Array<{ label: string; url: string; raw: string }> = [];
	let index = 0;
	while (index < text.length) {
		const middle = text.indexOf('](', index);
		if (middle === -1) break;
		const open = text.lastIndexOf('[', middle);
		if (open === -1 || open < index) {
			index = middle + 2;
			continue;
		}
		let depth = 0;
		let end = -1;
		for (let cursor = middle + 1; cursor < text.length; cursor += 1) {
			const character = text[cursor];
			if (character === '(') depth += 1;
			else if (character === ')') {
				depth -= 1;
				if (depth === 0) {
					end = cursor;
					break;
				}
			}
		}
		if (end === -1) break;
		const label = text.slice(open + 1, middle).trim();
		const url = text.slice(middle + 2, end).trim();
		if (url) links.push({ label: label || url, url, raw: text.slice(open, end + 1) });
		index = end + 1;
	}
	return links;
}

function prettyFileLabel(label: string): string {
	return label
		.replace(/\.(pdf|xlsx|xls|docx?|zip)$/i, '')
		.replace(/[_-]+/g, ' ')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

// ------------------------------------------------------------ checklist trees

function parseChecklist(lines: string[]): ChecklistItem[] {
	const root: ChecklistItem[] = [];
	const stack: Array<{ indent: number; item: ChecklistItem }> = [];

	for (const line of lines) {
		const match = /^(\s*)- \[(x|X| )\]\s+(.*)$/.exec(line);
		if (!match) continue;
		const indent = match[1].replace(/\t/g, '    ').length;
		const done = match[2].toLowerCase() === 'x';
		let label = match[3].replace(/\s{2,}$/, '').trim();

		let playtimeAtCompletion: number | undefined;
		const timeMatch = /\((\d{1,3}):(\d{2})\)\s*$/.exec(label);
		if (timeMatch) {
			playtimeAtCompletion = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);
			label = label.slice(0, timeMatch.index).trim();
		}

		let url: string | undefined;
		const linkMatch = parseMarkdownLinks(label)[0];
		if (linkMatch) {
			url = linkMatch.url;
			label = label.replace(linkMatch.raw, linkMatch.label).trim();
		}

		label = label.replace(/\+\+/g, '').replace(/\s{2,}/g, ' ').trim();

		const item: ChecklistItem = {
			id: uid(),
			label,
			state: done ? 'done' : 'todo',
			children: []
		};
		if (url) item.url = url;
		if (playtimeAtCompletion !== undefined) item.playtimeAtCompletion = playtimeAtCompletion;

		while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
		if (stack.length) stack[stack.length - 1].item.children.push(item);
		else root.push(item);
		stack.push({ indent, item });
	}

	return root;
}

// --------------------------------------------------------------- game notes

interface ParsedGame {
	title: string;
	order: number;
	goal: string;
	goalUrl?: string;
	totalPlaytime?: number;
	checklist: ChecklistItem[];
	referenceLinks: Array<{ label: string; url: string }>;
}

function parseGameNote(content: string): ParsedGame {
	const lines = content.split(/\r?\n/);
	const titleIndex = lines.findIndex((line) => /^#\s+/.test(line));
	const titleLine = titleIndex === -1 ? '' : lines[titleIndex];
	const titleMatch = /^#\s+(\d+)\.(\d+)\s+(.*)$/.exec(titleLine);
	const order = titleMatch ? Number(titleMatch[2]) : 1;
	const title = (titleMatch ? titleMatch[3] : titleLine.replace(/^#\s+/, '')).trim();

	let end = lines.findIndex((line, index) => index > titleIndex && /^##\s+/.test(line));
	if (end === -1) end = lines.length;

	let goalBlock = lines.slice(titleIndex + 1, end).join(' ').trim();

	let totalPlaytime: number | undefined;
	const timeMatch = /\((\d+)H\s*(\d+)M\)/.exec(goalBlock);
	if (timeMatch) {
		totalPlaytime = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);
		goalBlock = goalBlock.replace(timeMatch[0], '');
	}

	let goalUrl: string | undefined;
	const linkMatch = parseMarkdownLinks(goalBlock)[0];
	if (linkMatch) {
		goalUrl = linkMatch.url;
		goalBlock = goalBlock.replace(linkMatch.raw, linkMatch.label);
	}

	const goal = goalBlock.replace(/\+\+/g, '').replace(/\s{2,}/g, ' ').trim();

	const sections = sectionsOf(content);
	return {
		title,
		order,
		goal,
		goalUrl,
		totalPlaytime,
		checklist: parseChecklist(sections.get('checklist') ?? []),
		referenceLinks: extractLinks(sections.get('references') ?? [])
	};
}

// -------------------------------------------------------------- designations

function parseDesignations(lines: string[] | undefined): Array<{ key: string; role: string }> {
	const rows: Array<{ key: string; role: string }> = [];
	for (const line of lines ?? []) {
		const match = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/.exec(line.trim());
		if (!match) continue;
		const key = match[1].trim();
		const role = match[2].trim();
		if (!key || !role) continue;
		if (/^game$/i.test(key)) continue;
		if (/^[:\-\s]+$/.test(key)) continue;
		rows.push({ key, role });
	}
	return rows;
}

function normalizeTitle(value: string): string {
	return normalize(value).replace(/\bversion\b/g, '').replace(/\s{2,}/g, ' ').trim();
}

function roleForGame(title: string, designations: Array<{ key: string; role: string }>): string {
	const normalized = normalizeTitle(title);
	const sorted = [...designations].sort((a, b) => b.key.length - a.key.length);
	for (const designation of sorted) {
		const key = normalizeTitle(designation.key);
		if (key && normalized.includes(key)) return designation.role;
	}
	return 'Extra';
}

// ------------------------------------------------------------------- changelog

function parseChangelog(content: string): ChangelogEntry[] {
	const entries: ChangelogEntry[] = [];
	let currentDate: string | null = null;
	for (const line of content.split(/\r?\n/)) {
		const heading = /^#{1,3}\s+(\d{4}-\d{2}-\d{2})\s*$/.exec(line);
		if (heading) {
			currentDate = heading[1];
			continue;
		}
		const bullet = /^-\s+(.*)$/.exec(line);
		if (bullet && currentDate) {
			entries.push({ id: uid(), date: currentDate, text: bullet[1].trim() });
		}
	}
	return entries;
}

// ------------------------------------------------------- changelog → item dates

interface Candidate {
	item: ChecklistItem;
	game: Game;
	tokens: string[];
}

function gameAliases(game: Game): string[] {
	const base = normalizeTitle(game.title); // e.g. "pokemon blue jpn"
	const aliases = new Set<string>();
	aliases.add(base);
	aliases.add(base.replace(/\b(jpn|eng)\b/g, '').trim());
	aliases.add(base.replace(/^pokemon\s+/, '').trim());
	aliases.add(base.replace(/^pokemon\s+/, '').replace(/\b(jpn|eng)\b/g, '').trim());
	return [...aliases].filter(Boolean);
}

function detectGame(entryText: string, games: Game[]): Game | null {
	const padded = ` ${entryText} `;
	let best: { game: Game; length: number } | null = null;
	for (const game of games) {
		for (const alias of gameAliases(game)) {
			if (padded.includes(` ${alias} `) && (!best || alias.length > best.length)) {
				best = { game, length: alias.length };
			}
		}
	}
	return best?.game ?? null;
}

function stripGameMention(entryText: string, game: Game | null): string {
	let text = entryText;
	if (game) {
		for (const alias of gameAliases(game)) {
			for (const preposition of ['in', 'of', 'from']) {
				text = text.replace(
					new RegExp(`\\b${preposition}\\s+${escapeRegExp(alias)}\\b`, 'g'),
					' '
				);
			}
		}
	}
	return text
		.replace(/\bof professor oak challenge\b/g, ' ')
		.replace(/\bin generation \d+\b/g, ' ')
		.replace(/^(completed|revived|obtained|caught|rng|used)\b/g, ' ')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

function buildCandidates(games: Game[]): Candidate[] {
	const candidates: Candidate[] = [];
	const walk = (items: ChecklistItem[], game: Game, ancestors: string[]) => {
		for (const item of items) {
			const pathLabels = [...ancestors, item.label];
			candidates.push({ item, game, tokens: tokensOf(pathLabels.join(' ')) });
			if (item.children.length) walk(item.children, game, pathLabels);
		}
	};
	for (const game of games) walk(game.checklist, game, []);
	return candidates;
}

function doneLeaves(item: ChecklistItem): ChecklistItem[] {
	if (item.children.length === 0) return item.state === 'done' ? [item] : [];
	return item.children.flatMap(doneLeaves);
}

function applyDate(item: ChecklistItem, date: string): ChecklistItem[] {
	const leaves = doneLeaves(item);
	for (const leaf of leaves) leaf.completedAt = date;
	return leaves;
}

// ------------------------------------------------------------------ attachments

function makeReference(
	label: string,
	url: string,
	links: Record<string, string>
): Reference {
	const reference: Reference = { id: uid(), label, url };

	if (/^Attachments\//i.test(url)) {
		const filename = decodeURIComponent(url.split('/').pop() ?? '');
		const cleanedLabel = prettyFileLabel(label);
		const candidates = [label, filename, cleanedLabel];
		const mapped = candidates
			.map((candidate) => links[candidate] ?? links[candidate.toLowerCase()])
			.find((value) => typeof value === 'string' && value.trim() !== '');

		if (mapped) return { ...reference, label: cleanedLabel, url: mapped.trim(), note: 'Google Drive' };

		if (/nintendo.?power.*red.*blue/i.test(label)) {
			return {
				...reference,
				label: cleanedLabel,
				url: 'https://archive.org/details/NintendoPower1998PokemonRedBlue'
			};
		}
		if (/stadium.*guide|player.?s guide/i.test(label) && /stadium/i.test(label)) {
			return {
				...reference,
				label: cleanedLabel,
				url: 'https://archive.org/details/pokemon-stadium-nintendo-power'
			};
		}
		return {
			...reference,
			label: cleanedLabel,
			url: '',
			note: 'Upload this file to Google Drive, then paste the link here'
		};
	}

	if (label.startsWith('http://') || label.startsWith('https://')) {
		try {
			reference.label = new URL(label).hostname.replace(/^www\./, '');
		} catch {
			/* keep label */
		}
	}
	return reference;
}

// ----------------------------------------------------------------------- rules

function cleanRules(content: string): string {
	const lines = content.split(/\r?\n/);
	const output: string[] = [];
	let skippingToc = false;

	for (const line of lines) {
		if (/^#\s+100%\s+Pokémon Completionism Checklist/i.test(line)) continue;
		if (/^##\s+Table of Contents/i.test(line)) {
			skippingToc = true;
			continue;
		}
		if (skippingToc && /^##\s+/.test(line)) skippingToc = false;
		if (skippingToc) continue;
		if (/^##\s*$/.test(line)) continue;
		output.push(line);
	}

	const text = output.join('\n');
	const generationsHeading = text.search(/^##\s+Generations\s*$/m);
	return (generationsHeading >= 0 ? text.slice(0, generationsHeading) : text).trim();
}

// ------------------------------------------------------------------------ main

async function readText(filePath: string): Promise<string> {
	return readFile(filePath, 'utf8');
}

async function findFile(directory: string, pattern: RegExp): Promise<string> {
	const entries = await readdir(directory, { withFileTypes: true });
	for (const entry of entries) {
		const fullPath = path.join(directory, entry.name);
		if (entry.isDirectory()) {
			try {
				return await findFile(fullPath, pattern);
			} catch {
				continue;
			}
		} else if (pattern.test(entry.name)) {
			return fullPath;
		}
	}
	throw new Error(`Could not find ${pattern}`);
}

async function main() {
	const sampleRoot = path.resolve(process.argv[2] ?? 'sample');
	const outDir = path.resolve('data-backup');
	await mkdir(outDir, { recursive: true });

	const generationDir = (await readdir(sampleRoot, { withFileTypes: true }))
		.filter((entry) => entry.isDirectory() && /^Generation\s+1$/i.test(entry.name))
		.map((entry) => path.join(sampleRoot, entry.name))[0];
	if (!generationDir) throw new Error('Generation 1 folder not found in the sample directory.');

	const masterFile = await findFile(
		sampleRoot,
		/100.*Pok.*Completionism.*Checklist.*\.md$/i
	);
	const rules = cleanRules(await readText(masterFile));

	const logisticsFile = await findFile(generationDir, /Logistics.*\.md$/i);
	const logistics = await readText(logisticsFile);
	const logisticsSections = sectionsOf(logistics);

	const designations = parseDesignations(logisticsSections.get('mainline game designations'));

	// Map attachment links (Google Drive etc.) from data-backup/links.json when present.
	let links: Record<string, string> = {};
	try {
		links = JSON.parse(await readText(path.join(outDir, 'links.json')));
	} catch {
		/* template is generated below */
	}

	// Parse game notes.
	const gameFiles: string[] = [];
	const walkGeneration = async (directory: string) => {
		for (const entry of await readdir(directory, { withFileTypes: true })) {
			const fullPath = path.join(directory, entry.name);
			if (entry.isDirectory()) await walkGeneration(fullPath);
			else if (
				entry.name.endsWith('.md') &&
				!/Logistics/i.test(entry.name) &&
				/^\d+\.\d+\s/.test(entry.name)
			) {
				gameFiles.push(fullPath);
			}
		}
	};
	await walkGeneration(generationDir);

	const games: Game[] = [];
	const attachmentLabels = new Set<string>();

	for (const file of gameFiles) {
		const parsed = parseGameNote(await readText(file));
		const references = parsed.referenceLinks.map((link) => {
			if (/^Attachments\//i.test(link.url)) attachmentLabels.add(link.label);
			return makeReference(link.label, link.url, links);
		});

		const game: Game = {
			id: uid(),
			order: parsed.order,
			title: parsed.title,
			language: /\(jpn\)/i.test(parsed.title) ? 'JPN' : 'ENG',
			role: roleForGame(parsed.title, designations),
			goal: parsed.goal,
			totalPlaytime: parsed.totalPlaytime,
			checklist: parsed.checklist,
			references,
			memories: []
		};
		if (parsed.goalUrl) game.goalUrl = parsed.goalUrl;
		games.push(game);
	}
	games.sort((a, b) => a.order - b.order);

	const generation: Generation = {
		id: uid(),
		number: 1,
		name: 'Generation 1',
		hardware: bullets(logisticsSections.get('hardware')),
		notes: bullets(logisticsSections.get('notes')),
		references: extractLinks(logisticsSections.get('references')).map((link) =>
			makeReference(link.label, link.url, {})
		),
		games
	};

	// Changelog + best-effort retro-dating.
	const changelog = parseChangelog(await readText(path.join(sampleRoot, 'Changelog', 'Changelog.md')));

	// Seed the generation's calendar span from the journal's first/last entries.
	const journalDates = changelog
		.map((entry) => entry.date)
		.filter(Boolean)
		.sort();
	if (journalDates.length > 0) {
		generation.startDate = journalDates[0];
		generation.endDate = journalDates[journalDates.length - 1];
	}

	const candidates = buildCandidates(games);
	const chronological = [...changelog].sort((a, b) => a.date.localeCompare(b.date));
	let matched = 0;
	const unmatched: string[] = [];

	for (const entry of chronological) {
		const normalizedEntry = normalize(entry.text);
		if (!/^(completed|revived|obtained|caught|rng|used)\b/i.test(entry.text)) continue;

		const game = detectGame(normalizedEntry, games);
		const stripped = stripGameMention(normalizedEntry, game);
		const entryTokens = tokensOf(stripped);
		if (!entryTokens.length) continue;

		const pool = game ? candidates.filter((candidate) => candidate.game.id === game.id) : candidates;
		let best: { candidate: Candidate; score: number } | null = null;
		for (const candidate of pool) {
			const score = scoreTokens(entryTokens, candidate.tokens);
			if (score >= 0.5 && (!best || score > best.score)) best = { candidate, score };
		}

		if (!best) {
			unmatched.push(`${entry.date}  ${entry.text}`);
			continue;
		}

		const leaves = applyDate(best.candidate.item, entry.date);
		if (!leaves.length) {
			unmatched.push(`${entry.date}  ${entry.text}  (matched an unfinished item)`);
			continue;
		}
		entry.auto = true;
		entry.itemId = best.candidate.item.id;
		entry.gameId = best.candidate.game.id;
		matched += 1;
	}

	const data: AppData = {
		schemaVersion: SCHEMA_VERSION,
		rules,
		generations: [generation],
		changelog,
		teams: []
	};

	// Write a links template if one does not exist yet.
	const linksPath = path.join(outDir, 'links.json');
	try {
		await stat(linksPath);
	} catch {
		const template: Record<string, string> = {};
		for (const label of [...attachmentLabels].sort()) template[label] = '';
		template['(Nintendo_Power_1998)_-_Pokemon_Red_&_Blue.pdf'] ??= '';
		template["Pokemon_Stadium_Official_Player's_Guide.pdf"] ??= '';
		template['Gen1 TID RNG.xlsx'] ??= '';
		await writeFile(linksPath, `${JSON.stringify(template, null, 2)}\n`);
		console.log(`Wrote ${path.relative(process.cwd(), linksPath)} — paste Google Drive links there and re-run.`);
	}

	const outFile = path.join(outDir, 'gen1.json');
	await writeFile(outFile, `${JSON.stringify(data, null, 2)}\n`);

	const countItems = (items: ChecklistItem[]): { done: number; total: number } =>
		items.reduce(
			(acc, item) => {
				if (item.children.length) {
					const child = countItems(item.children);
					return { done: acc.done + child.done, total: acc.total + child.total };
				}
				return { done: acc.done + (item.state === 'done' ? 1 : 0), total: acc.total + 1 };
			},
			{ done: 0, total: 0 }
		);

	console.log(`\nWrote ${path.relative(process.cwd(), outFile)}`);
	console.log(`  games:      ${games.length}`);
	console.log(`  checklist:  ${countItems(games.flatMap((game) => game.checklist)).done} / ${countItems(games.flatMap((game) => game.checklist)).total} leaves done`);
	console.log(`  changelog:  ${changelog.length} entries (${matched} linked to checklist items)`);
	console.log(`  rules:      ${rules.length} characters`);
	for (const game of games) {
		console.log(`    ${game.order}. ${game.title} — ${game.role} — ${game.totalPlaytime ?? '?'} min`);
	}
	if (unmatched.length) {
		console.log(`\n  ${unmatched.length} entries stayed freeform (no confident item match):`);
		for (const line of unmatched.slice(0, 12)) console.log(`    ${line}`);
		if (unmatched.length > 12) console.log(`    …and ${unmatched.length - 12} more`);
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
