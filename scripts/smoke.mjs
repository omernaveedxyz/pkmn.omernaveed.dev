/**
 * End-to-end smoke test against the production build.
 *
 *   npm run build && npm run smoke
 *
 * It boots `vite preview`, drives the app with Playwright (Chromium), and
 * checks the whole lifecycle: onboarding, example template, toggling items,
 * changelog auto-logging, persistence, deferred state, export and real-data
 * import from data-backup/gen1.json.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const PORT = 4173;
const BASE = (process.env.BASE_URL ?? `http://localhost:${PORT}`).replace(/\/$/, '');
const isLocal = !process.env.BASE_URL;
const BACKUP = 'data-backup/gen1.json';

if (!existsSync('build/index.html') && isLocal) {
	console.error('build/ is missing — run `npm run build` first.');
	process.exit(1);
}
if (!existsSync(BACKUP)) {
	console.error(`${BACKUP} is missing — run \`npm run import:notes\` first.`);
	process.exit(1);
}

const expected = JSON.parse(readFileSync(BACKUP, 'utf8'));
const expectedGames = expected.generations[0].games.length;

const server = isLocal
	? spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], {
			stdio: 'ignore',
			env: process.env
		})
	: null;

async function waitForServer() {
	for (let attempt = 0; attempt < 80; attempt += 1) {
		try {
			const response = await fetch(BASE);
			if (response.ok) return;
		} catch {
			// not up yet
		}
		await sleep(250);
	}
	throw new Error('preview server did not start');
}

let browser;
let passed = 0;
/** @param {string} name */
const remember = (name) => {
	passed += 1;
	console.log(`  ✓ ${name}`);
};

try {
	if (isLocal) await waitForServer();
	browser = await chromium.launch();
	const context = await browser.newContext({
		acceptDownloads: true,
		viewport: { width: 1280, height: 900 },
		colorScheme: 'light'
	});
	const page = await context.newPage();

	/** @type {string[]} */
	const jsErrors = [];
	page.on('pageerror', (error) => jsErrors.push(String(error)));
	page.on('console', (message) => {
		if (
			message.type() === 'error' &&
			!/failed to load resource|favicon|raw\.githubusercontent|ERR_/i.test(message.text())
		) {
			const location = message.location()?.url ?? '';
			jsErrors.push(`${message.text()} ${location}`);
		}
	});

	/** @param {string} color */
	async function expectSectionBarColor(color) {
		await page.waitForFunction(
			(expected) => {
				const fill = document.querySelector('section [class~="h-1.5"] > div');
				return Boolean(fill && getComputedStyle(fill).backgroundColor === expected);
			},
			color
		);
	}

	console.log('\nonboarding + example template');
	await page.goto(BASE);
	await page.getByRole('heading', { name: /Start your Pokémon journey/ }).waitFor();
	remember('first visit shows onboarding');

	await page.getByRole('button', { name: /Load example template/ }).click();
	await page.getByText('Example Generation').first().waitFor();
	remember('example template loads');

	await page.getByRole('link', { name: 'Example Generation', exact: true }).click();
	await page.getByRole('heading', { name: 'Example Generation', exact: true }).waitFor();
	remember('generation page renders');
	await page.getByText('90 days').waitFor();
	remember('generation calendar span renders');

	await page.getByRole('link', { name: /Pokémon Red Version/ }).click();
	await page.getByText('Chose a starter').first().waitFor();
	await page.locator('img[src^="blob:"]').first().waitFor();
	remember('example memories render with images');

	await page.goto(BASE);
	await page.getByRole('link', { name: 'Example Generation II' }).click();
	await page.getByRole('link', { name: /Pokémon Crystal Version/ }).click();
	await page.getByText('Pre-Badge 1 (Caught 10)').waitFor();
	remember('game page renders checklist');

	console.log('\nchecklist interaction');
	await page.getByRole('button', { name: /^Mark "Collect every item in the region" as done$/ }).click();
	await page.getByRole('button', { name: /^Mark "Collect every item in the region" as not done$/ }).waitFor();
	remember('item toggles to done');

	const itemRow = page
		.locator('[id^="item-"]')
		.filter({ hasText: 'Collect every item in the region' })
		.first();
	await itemRow.getByTitle('Edit completion date').click();
	await itemRow.locator('input[type="date"]').fill('2026-10-04');
	await itemRow.getByText('Oct 4, 2026').waitFor();
	remember('completion date can be edited');

	await page.waitForFunction(() =>
		(localStorage.getItem('pkmn-tracker-data') ?? '').includes('2026-10-04')
	);
	const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null'));
	if (!stored) throw new Error('nothing was persisted to localStorage');
	remember('state persisted to localStorage');

	await page.reload();
	await page.getByRole('button', { name: /^Mark "Collect every item in the region" as not done$/ }).waitFor();
	await page.getByText('Oct 4, 2026').waitFor();
	remember('completion and edited date survive reload');

	await page.getByRole('link', { name: /Changelog/ }).click();
	await page.getByText('Completed Collect every item in the region in Pokémon Crystal Version').waitFor();
	await page.getByText('Oct 4, 2026').first().waitFor();
	remember('changelog auto-entry created and follows the edited date');

	console.log('\nchecklist drag reordering');
	await page.goto(BASE);
	await page.getByRole('link', { name: 'Example Generation II' }).click();
	await page.getByRole('link', { name: /Pokémon Crystal Version/ }).click();
	await page.getByRole('button', { name: 'Edit' }).click();

	/**
	 * @param {string} sourceLabel
	 * @param {string} targetLabel
	 * @param {'before' | 'after'} part
	 */
	async function dragRow(sourceLabel, targetLabel, part) {
		const source = await page
			.getByRole('button', { name: `Drag to reorder ${sourceLabel}` })
			.boundingBox();
		const target = await page
			.locator('[data-checklist-row]')
			.filter({ hasText: targetLabel })
			.first()
			.boundingBox();
		if (!source || !target) throw new Error('checklist rows are not visible for dragging');
		const x = source.x + source.width / 2;
		const y = target.y + (part === 'after' ? target.height - 3 : 3);
		await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
		await page.mouse.down();
		await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2 + 12, {
			steps: 3
		});
		await page.mouse.move(x, y, { steps: 12 });
		await page.mouse.up();
	}

	await dragRow('Optional side quest', 'Collect every item in the region', 'before');
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const labels = data?.generations?.[1]?.games?.[0]?.checklist?.map(
			/** @param {{ label: string }} item */ (item) => item.label
		);
		return labels?.indexOf('Optional side quest') === 2;
	});
	remember('root checklist items can be dragged to reorder');

	await dragRow('Defeat the gym leader', 'Defeat the gym trainers', 'before');
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const labels = data?.generations?.[1]?.games?.[0]?.checklist?.[1]?.children?.map(
			/** @param {{ label: string }} item */ (item) => item.label
		);
		return labels?.[0] === 'Defeat the gym leader';
	});
	remember('nested checklist items can be dragged to reorder');

	await dragRow('Defeat the gym leader', 'Optional side quest', 'before');
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[1]?.games?.[0]?.checklist?.[1]?.children?.[0]?.label === 'Defeat the gym leader';
	});
	remember('cross-level drops are ignored');

	console.log('\ncross-tab sync');
	const page2 = await context.newPage();
	await page2.goto(page.url());
	const syncRow1 = page.locator('[data-checklist-row]').filter({ hasText: 'Optional side quest' }).first();
	const syncRow2 = page2.locator('[data-checklist-row]').filter({ hasText: 'Optional side quest' }).first();
	await syncRow2.getByText('deferred').waitFor();
	await syncRow1.getByTitle('Mark as not deferred').click();
	await syncRow2.getByText('deferred').waitFor({ state: 'detached' });
	await syncRow1.getByTitle('Mark as deferred (intentionally skipped)').click();
	await syncRow2.getByText('deferred').waitFor();
	remember('checklist changes sync across open tabs');

	const syncThemeButton = page.getByRole('button', { name: /^Theme:/ });
	for (let attempt = 0; attempt < 3; attempt += 1) {
		if (((await syncThemeButton.getAttribute('aria-label')) ?? '').includes('Auto')) break;
		await syncThemeButton.click();
	}
	if ((await page.evaluate(() => localStorage.getItem('pkmn-theme'))) !== null) {
		throw new Error('auto theme should not be written to localStorage');
	}
	await syncThemeButton.click();
	await syncThemeButton.click();
	await page2.waitForFunction(() => document.documentElement.classList.contains('dark'));
	if ((await page.evaluate(() => localStorage.getItem('pkmn-theme'))) !== 'dark') {
		throw new Error('manual theme choice was not stored');
	}
	await syncThemeButton.click();
	await page2.waitForFunction(() => !document.documentElement.classList.contains('dark'));
	if ((await page.evaluate(() => localStorage.getItem('pkmn-theme'))) !== null) {
		throw new Error('auto theme should remove the stored theme');
	}
	await page2.close();
	remember('theme changes sync across open tabs');

	console.log('\nchangelog editing + deferred state');
	await page.goto(BASE);
	await page.getByRole('link', { name: 'Example Generation II' }).click();
	await page.getByRole('link', { name: /Pokémon Gold Version/ }).click();
	await page.getByRole('button', { name: 'Edit' }).click();
	const row = page.locator('[id^="item-"]').filter({ hasText: 'Beat the Elite Four' }).first();
	await row.getByTitle('Mark as deferred (intentionally skipped)').click();
	await row.getByText('deferred').waitFor();
	remember('item can be marked deferred in edit mode');
	await page.getByRole('button', { name: 'Editing' }).click();

	console.log('\nsettings, export, reset');
	await page.getByRole('button', { name: 'Settings and data' }).click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: /Export backup/ }).click()
	]);
	const filename = download.suggestedFilename();
	if (!/^pkmn-tracker-\d{4}-\d{2}-\d{2}\.zip$/.test(filename)) {
		throw new Error(`unexpected export filename: ${filename}`);
	}
	const firstZip = unzipSync(new Uint8Array(readFileSync(await download.path())));
	if (!firstZip['data.json']) throw new Error('export archive is missing data.json');
	remember(`export downloads ${filename}`);

	await page.getByRole('button', { name: 'Reset everything' }).click();
	await page
		.getByRole('dialog', { name: 'Reset all data?' })
		.getByRole('button', { name: 'Reset everything' })
		.click();
	await page.goto(BASE);
	await page.getByRole('heading', { name: /Start your Pokémon journey/ }).waitFor();
	remember('reset clears all local data');

	console.log('\nimporting the real backup');
	await page.setInputFiles('input[type="file"]', BACKUP);
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.getByRole('link', { name: 'Generation 1' }).waitFor();
	await page.getByText(`${expectedGames} games`).first().waitFor();
	remember(`backup imports (${expectedGames} games)`);

	await page.waitForFunction((expected) => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[0]?.games?.length === expected;
	}, expectedGames);
	const summary = await page.evaluate(() => JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null'));
	if (summary?.generations?.length !== 1 || summary.generations[0].games.length !== expectedGames) {
		throw new Error('imported data does not match the backup');
	}
	remember('imported data matches the backup');

	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: /Pokémon Red Version/ }).waitFor();
	remember('generation overview lists all games');
	await page.getByText('104 days').waitFor();
	remember('generation calendar span seeded from the notes');

	console.log('\nprofessor oak tracker');
	await page.locator('a[href$="/oak"]').click();
	await page.getByRole('button', { name: /Start with section template/ }).click();
	await page.getByText('Pre-Badge 1', { exact: true }).waitFor();
	await page.getByText('Post-Game', { exact: true }).waitFor();
	remember('oak tracker enables with template sections');

	await page.getByRole('button', { name: 'Add Pokémon' }).first().click();
	const picker = page.getByRole('dialog', { name: 'Add Pokémon to Pre-Badge 1' });
	await picker.getByRole('button', { name: 'Paste list' }).click();
	await picker.getByLabel(/Names or dex numbers/).fill('Squirtle, Bulbasaur, Charmander');
	await picker.getByRole('button', { name: 'Add 3 Pokémon' }).click();
	await page.getByRole('button', { name: 'Bulbasaur' }).waitFor();
	await page.getByRole('button', { name: 'Charmander' }).waitFor();
	await page.getByRole('button', { name: 'Squirtle' }).waitFor();
	remember('pokemon can be bulk-added from a pasted list');

	const tileOrder = await page
		.locator('button[data-status]')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
	if (tileOrder.join(',') !== 'Bulbasaur,Charmander,Squirtle') {
		throw new Error(`oak section is not sorted by dex: ${tileOrder.join(',')}`);
	}
	remember('oak entries display in national dex order');

	const serebiiLink = page.getByRole('link', { name: 'Open Bulbasaur on Serebii' });
	if (
		(await serebiiLink.getAttribute('href')) !== 'https://www.serebii.net/pokedex/001.shtml' ||
		(await serebiiLink.getAttribute('target')) !== '_blank'
	) {
		throw new Error('oak tile does not link to the generation serebii pokedex');
	}
	remember('oak tiles link to the generation serebii pokedex');

	await page.getByRole('button', { name: 'Add Pokémon' }).nth(1).click();
	const secondPicker = page.getByRole('dialog', { name: 'Add Pokémon to Pre-Badge 2' });
	await secondPicker.getByLabel('Search Pokémon').fill('Bulbasaur');
	const trackedResult = secondPicker.getByRole('button', { name: /Bulbasaur/ });
	await trackedResult.waitFor();
	if (!(await trackedResult.isDisabled())) {
		throw new Error('already-tracked search result should be disabled');
	}
	await secondPicker.getByText('Added').first().waitFor();
	await secondPicker.getByRole('button', { name: 'Paste list' }).click();
	await secondPicker.getByLabel(/Names or dex numbers/).fill('Bulbasaur, Pidgey');
	await secondPicker.getByText(/1 to add/).waitFor();
	await secondPicker.getByRole('button', { name: 'Add 1 Pokémon' }).click();
	await page.getByRole('button', { name: 'Pidgey' }).waitFor();
	remember('picker grays out pokemon already tracked elsewhere');

	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[0]?.oak?.sections?.[1]?.entries?.length === 1;
	});
	const defaultGames = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return (
			data?.generations?.[0]?.oak?.sections?.[0]?.entries?.map(
				/** @param {{ gameIds?: string[] }} entry */
				(entry) => entry.gameIds ?? []
			) ?? []
		);
	});
	if (
		defaultGames.length !== 3 ||
		defaultGames.some(
			/** @param {string[]} ids */
			(ids) => ids.length > 0
		)
	) {
		throw new Error('new oak entries should start with no games');
	}
	remember('new oak entries default to any game');

	await page.getByRole('button', { name: 'Charmander' }).click();
	const caughtStatus = await page
		.getByRole('button', { name: 'Charmander' })
		.getAttribute('data-status');
	if (caughtStatus !== 'caught') throw new Error('oak tile did not toggle to caught');
	remember('oak tiles toggle caught status');
	await expectSectionBarColor('rgb(239, 68, 68)');
	remember('progress bar stays red below 50%');

	const squirtleTile = page.getByRole('button', { name: 'Squirtle' }).locator('..');
	await squirtleTile.getByTitle('Toggle needs-evolution').click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return (
			data?.generations?.[0]?.oak?.sections?.[0]?.entries?.find(
				/** @param {{ name: string; status: string }} entry */
				(entry) => entry.name === 'Squirtle'
			)?.status === 'evolve'
		);
	});
	remember('oak entries can be flagged as needing evolution');

	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const section1 = page.locator('section').filter({ hasText: 'Pre-Badge 1' }).first();
	await section1.getByRole('button', { name: 'Select tiles' }).click();
	await section1.getByRole('button', { name: 'Select all' }).waitFor();

	const dragStart = await page.getByRole('button', { name: /Bulbasaur/ }).boundingBox();
	const dragEnd = await page.getByRole('button', { name: /Squirtle/ }).boundingBox();
	if (!dragStart || !dragEnd) throw new Error('oak tiles are not visible for drag selection');
	await page.mouse.move(dragStart.x + dragStart.width / 2, dragStart.y + dragStart.height / 2);
	await page.mouse.down();
	await page.mouse.move(dragEnd.x + dragEnd.width / 2, dragEnd.y + dragEnd.height / 2, {
		steps: 8
	});
	await page.mouse.up();
	await section1.getByText('3 selected').waitFor();
	const statusAfterDrag = await page
		.getByRole('button', { name: /Bulbasaur/ })
		.getAttribute('data-status');
	if (statusAfterDrag !== 'todo') throw new Error('drag selection changed caught status');
	remember('dragging across tiles selects them');

	await section1.getByRole('button', { name: 'Red', exact: true }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const entries = data?.generations?.[0]?.oak?.sections?.[0]?.entries ?? [];
		return (
			entries.length === 3 &&
			entries.every(
				/** @param {{ gameIds?: string[] }} entry */
				(entry) => (entry.gameIds ?? []).length === 1
			)
		);
	});
	remember('a game can be added to many entries at once');

	await section1.getByRole('button', { name: 'Select tiles' }).click();
	await section1.getByRole('button', { name: 'Select all' }).click();
	await section1.getByRole('button', { name: 'Blue', exact: true }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const entries = data?.generations?.[0]?.oak?.sections?.[0]?.entries ?? [];
		return (
			entries.length === 3 &&
			entries.every(
				/** @param {{ gameIds?: string[] }} entry */
				(entry) => (entry.gameIds ?? []).length === 2
			)
		);
	});
	remember('multiple games can be added to the same entries');

	await section1.getByRole('button', { name: 'Select tiles' }).click();
	await section1.getByRole('button', { name: 'Select all' }).click();
	await section1.getByRole('button', { name: 'Any game', exact: true }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const entries = data?.generations?.[0]?.oak?.sections?.[0]?.entries ?? [];
		return (
			entries.length === 3 &&
			entries.every(
				/** @param {{ gameIds?: string[] }} entry */
				(entry) => (entry.gameIds ?? []).length === 0
			)
		);
	});
	remember('games can be cleared back to any game');

	const bulbasaurTile = page.getByRole('button', { name: 'Bulbasaur' }).locator('..');
	await bulbasaurTile.getByTitle(/^Games:/).click();
	const gamesDialog = page.getByRole('dialog', { name: 'Where can Bulbasaur be caught?' });
	await gamesDialog.getByRole('checkbox', { name: 'Pokémon Red Version', exact: true }).check();
	await gamesDialog.getByRole('checkbox', { name: 'Pokémon Blue Version', exact: true }).check();
	await gamesDialog.getByRole('button', { name: 'Save' }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const entry = data?.generations?.[0]?.oak?.sections?.[0]?.entries?.find(
			/** @param {{ name: string; gameIds?: string[] }} candidate */
			(candidate) => candidate.name === 'Bulbasaur'
		);
		return (entry?.gameIds ?? []).length === 2;
	});
	remember('a pokemon can be available in multiple games');
	const gameBadge = page.getByRole('button', { name: 'Bulbasaur' }).locator('..').getByTitle(/^Games:/);
	const badgeText = (await gameBadge.textContent())?.trim();
	const badgeTitle = await gameBadge.getAttribute('title');
	if (
		badgeText !== 'Blue + Red' ||
		!(badgeTitle ?? '').includes('Pokémon Blue Version, Pokémon Red Version')
	) {
		throw new Error(`selected games are not sorted alphabetically: ${badgeText} / ${badgeTitle}`);
	}
	remember('selected games display alphabetically');

	const section2 = page.locator('section').filter({ hasText: 'Pre-Badge 2' }).first();
	await section2.getByRole('button', { name: 'Add Pokémon' }).click();
	const section2Picker = page.getByRole('dialog', { name: 'Add Pokémon to Pre-Badge 2' });
	await section2Picker.getByRole('button', { name: 'Paste list' }).click();
	await section2Picker.getByLabel(/Names or dex numbers/).fill('Rattata');
	await section2Picker.getByRole('button', { name: 'Add 1 Pokémon' }).click();
	await page.getByRole('button', { name: 'Rattata' }).waitFor();

	await section2.getByRole('button', { name: 'Select tiles' }).click();
	await section2.getByRole('button', { name: 'Select all' }).click();
	await section2.getByRole('button', { name: 'Remove selected' }).click();
	await page
		.getByRole('dialog', { name: /Remove 2 Pokémon/ })
		.getByRole('button', { name: 'Remove', exact: true })
		.click();
	await page.getByRole('button', { name: 'Pidgey' }).waitFor({ state: 'detached' });
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[0]?.oak?.sections?.[1]?.entries?.length === 0;
	});
	const section2Count = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[0]?.oak?.sections?.[1]?.entries?.length ?? -1;
	});
	if (section2Count !== 0) throw new Error('bulk remove did not clear the section');
	remember('pokemon can be bulk-removed from a section');

	await page.getByRole('button', { name: 'Editing' }).click();

	await page.getByRole('button', { name: 'Bulbasaur' }).click();
	await page.getByRole('button', { name: 'Squirtle' }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return Boolean(
			data?.changelog?.some(
				/** @param {{ text: string }} entry */
				(entry) =>
					entry.text === 'Completed Pre-Badge 1 of the Professor Oak Challenge in Generation 1'
			)
		);
	});
	remember('completing an oak section logs a changelog entry');
	await expectSectionBarColor('rgb(16, 185, 129)');
	remember('progress bar turns green at 100%');

	await page.getByRole('button', { name: 'Charmander' }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return !data?.changelog?.some(
			/** @param {{ text: string }} entry */
			(entry) =>
				entry.text === 'Completed Pre-Badge 1 of the Professor Oak Challenge in Generation 1'
		);
	});
	remember('un-completing an oak section removes the entry');
	await expectSectionBarColor('rgb(234, 179, 8)');
	remember('progress bar turns yellow above 50%');

	console.log('\nunown dex tracker');
	const oakTabs = page.getByRole('navigation', { name: 'Professor Oak Challenge views' });
	await oakTabs.getByRole('link', { name: /Unown Dex/ }).click();
	await page.getByRole('button', { name: 'Enable Unown Dex' }).click();
	await page.getByRole('heading', { name: 'Unown forms' }).waitFor();

	await oakTabs.getByRole('link', { name: /Oak Challenge/ }).click();
	await page.getByText('Professor Oak Challenge', { exact: true }).first().waitFor();
	await oakTabs.getByRole('link', { name: /Unown Dex/ }).click();
	await page.getByRole('heading', { name: 'Unown forms' }).waitFor();
	remember('oak and unown views toggle from the top tabs');

	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data?.generations?.[0]?.unown?.sections?.length === 1;
	});
	const initialUnown = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const unown = data?.generations?.[0]?.unown;
		return {
			sections: unown?.sections?.length ?? 0,
			names: unown?.sections?.map(
				/** @param {{ name: string }} section */
				(section) => section.name
			)
		};
	});
	if (initialUnown.sections !== 1 || initialUnown.names?.[0] !== 'Stage 1') {
		throw new Error('Unown Dex should start with one independent stage');
	}
	remember('unown dex starts with an independent first stage');

	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const unownStage1 = page.locator('section[id^="unown-"]').first();
	await unownStage1.getByRole('button', { name: 'Rename stage' }).click();
	const renameDialog = page.getByRole('dialog', { name: 'Rename section' });
	await renameDialog.getByLabel('Section name').fill('Early Unown');
	await renameDialog.getByRole('button', { name: 'Save' }).click();
	await page.getByRole('heading', { name: 'Early Unown' }).waitFor();

	await page.getByRole('button', { name: 'Add stage' }).click();
	const addStageDialog = page.getByRole('dialog', { name: 'Add section' });
	await addStageDialog.getByLabel('Section name').fill('Late Unown');
	await addStageDialog.getByRole('button', { name: 'Add section' }).click();
	await page.getByRole('heading', { name: 'Late Unown' }).waitFor();

	await page.getByRole('button', { name: 'Add stage' }).click();
	const tempDialog = page.getByRole('dialog', { name: 'Add section' });
	await tempDialog.getByLabel('Section name').fill('Temp stage');
	await tempDialog.getByRole('button', { name: 'Add section' }).click();
	const tempStage = page.locator('section[id^="unown-"]').nth(2);
	await tempStage.getByRole('button', { name: 'Delete stage' }).click();
	await page
		.getByRole('dialog', { name: 'Delete "Temp stage"?' })
		.getByRole('button', { name: 'Delete', exact: true })
		.click();
	await tempStage.waitFor({ state: 'detached' });

	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const names = data?.generations?.[0]?.unown?.sections?.map(
			/** @param {{ name: string }} section */ (section) => section.name
		);
		return names?.length === 2 && names[0] === 'Early Unown' && names[1] === 'Late Unown';
	});
	const customStages = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const unown = data?.generations?.[0]?.unown;
		return {
			sections: unown?.sections?.length ?? 0,
			names: unown?.sections?.map(
				/** @param {{ name: string }} section */
				(section) => section.name
			)
		};
	});
	if (
		customStages.sections !== 2 ||
		customStages.names?.[0] !== 'Early Unown' ||
		customStages.names?.[1] !== 'Late Unown'
	) {
		throw new Error('Unown stages are not independently editable');
	}
	remember('unown stages can be renamed, added and deleted');

	await unownStage1.getByRole('button', { name: 'Add Unown' }).click();
	const unownPicker1 = page.getByRole('dialog', { name: 'Add Unown to Early Unown' });
	await unownPicker1.getByRole('button', { name: 'Unown A', exact: true }).click();
	await unownPicker1.getByRole('button', { name: 'Unown B', exact: true }).click();
	await unownPicker1.getByRole('button', { name: 'Unown !', exact: true }).click();
	await unownPicker1.getByRole('button', { name: 'Add 3 Unown' }).click();
	await unownStage1.getByRole('button', { name: 'Unown A', exact: true }).waitFor();
	remember('specific unown forms can be added to a stage');

	const unownOrder = await unownStage1
		.locator('button[data-status]')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
	if (unownOrder.join(',') !== 'Unown A,Unown B,Unown !') {
		throw new Error(`unown forms are not in canonical order: ${unownOrder.join(',')}`);
	}
	remember('unown forms display in canonical order');

	await unownStage1.getByRole('button', { name: 'Unown A', exact: true }).click();
	const unownCaught = await unownStage1
		.getByRole('button', { name: 'Unown A', exact: true })
		.getAttribute('data-status');
	if (unownCaught !== 'caught') throw new Error('unown form did not toggle to caught');
	remember('unown forms toggle caught status');

	const unownStage2 = page.locator('section[id^="unown-"]').nth(1);
	await unownStage2.getByRole('button', { name: 'Add Unown' }).click();
	const unownPicker2 = page.getByRole('dialog', { name: 'Add Unown to Late Unown' });
	const assignedA = unownPicker2.getByRole('button', { name: 'Unown A', exact: true });
	await assignedA.waitFor();
	if (!(await assignedA.isDisabled())) {
		throw new Error('forms assigned to another stage should be disabled');
	}
	await unownPicker2.getByRole('button', { name: 'Unown C', exact: true }).click();
	await unownPicker2.getByRole('button', { name: 'Add 1 Unown' }).click();
	await unownStage2.getByRole('button', { name: 'Unown C', exact: true }).waitFor();
	remember('forms assigned to another stage are disabled');

	await unownStage2.getByRole('button', { name: 'Unown C', exact: true }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return Boolean(
			data?.changelog?.some(
				/** @param {{ text: string }} entry */
				(entry) => entry.text === 'Completed Late Unown of the Unown Dex in Generation 1'
			)
		);
	});
	remember('completing an unown stage logs a changelog entry');

	await unownStage2.getByRole('button', { name: 'Unown C', exact: true }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return !data?.changelog?.some(
			/** @param {{ text: string }} entry */
			(entry) => entry.text === 'Completed Late Unown of the Unown Dex in Generation 1'
		);
	});
	remember('un-completing an unown stage removes the entry');

	await page.getByRole('button', { name: 'Editing' }).click();

	await page.getByRole('link', { name: 'Generation 1' }).first().click();
	await page.getByRole('link', { name: /Pokémon Yellow Version/ }).waitFor();

	// Setting a date on a completed item without a journal line must add one.
	await page.getByRole('link', { name: /Pokémon Yellow Version/ }).click();
	await page.getByText('Battle every trainer').waitFor();
	const battleRow = page
		.locator('[id^="item-"]')
		.filter({ hasText: 'Battle every trainer' })
		.first();
	await battleRow.getByTitle('Set completion date').click();
	await battleRow.locator('input[type="date"]').fill('2026-10-30');
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return Boolean(
			data?.changelog?.some(
				/** @param {{ text: string; date: string; auto?: boolean }} entry */
				(entry) =>
					entry.text === 'Completed Battle every trainer in Pokémon Yellow Version' &&
					entry.date === '2026-10-30' &&
					entry.auto
			)
		);
	});
	remember('adding a date to an undated item creates a changelog entry');

	await page.getByRole('navigation').getByRole('link', { name: 'About' }).click();
	await page.getByRole('heading', { name: 'Defining the Challenge' }).waitFor();
	remember('challenge rules render on the about page');

	await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: /Pokémon Red Version/ }).click();
	await page.getByText('Pre-Badge 1 (Caught 29)').waitFor();
	await page.getByText('112H 20M played').waitFor();
	await page.getByText('53H 56M').waitFor();
	remember('Red checklist + playtime milestones render');

	console.log('\nmemories');
	const tinyPng = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
		'base64'
	);
	await page.getByRole('button', { name: 'Add memory' }).click();
	const memoryDialog = page.getByRole('dialog', { name: 'Add memory' });
	await memoryDialog.locator('input[type="file"]').setInputFiles({
		name: 'elite-four.png',
		mimeType: 'image/png',
		buffer: tinyPng
	});
	await memoryDialog.getByLabel('Caption').fill('Elite Four team');
	await memoryDialog.getByRole('button', { name: 'Add memory' }).click();
	await page.getByText('Elite Four team').waitFor();
	await page.locator('img[src^="blob:"]').first().waitFor();
	remember('image memory attached to a game');

	await page.getByRole('button', { name: 'Add memory' }).click();
	const secondDialog = page.getByRole('dialog', { name: 'Add memory' });
	await secondDialog.locator('input[type="file"]').setInputFiles({
		name: 'diploma.png',
		mimeType: 'image/png',
		buffer: tinyPng
	});
	await secondDialog.getByLabel('Caption').fill('Diploma');
	await secondDialog.getByRole('button', { name: 'Add memory' }).click();
	await page.getByText('Diploma').waitFor();
	remember('multiple memories can be attached');

	await page.reload();
	await page.getByText('Elite Four team').waitFor();
	await page.getByText('Diploma').waitFor();
	await page.locator('img[src^="blob:"]').first().waitFor();
	remember('memory images survive reload');

	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByTitle('Move memory earlier').nth(1).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const captions =
			data?.generations?.[0]?.games?.[0]?.memories?.map(
				/** @param {{ caption: string }} memory */
				(memory) => memory.caption
			) ?? [];
		return captions[0] === 'Diploma' && captions[1] === 'Elite Four team';
	});
	remember('memories can be reordered');
	await page.getByRole('button', { name: 'Editing' }).click();

	console.log('\ngame icon');
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByTitle('Edit game').click();
	const gameDialog = page.getByRole('dialog', { name: 'Edit game' });
	await gameDialog.getByLabel('Image URL or Pokédex number').fill('25');
	await gameDialog.getByRole('button', { name: 'Save changes' }).click();
	await page.waitForFunction(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const icon = data?.generations?.[0]?.games?.[0]?.icon;
		return icon?.kind === 'url' && icon.value.endsWith('/25.png');
	});
	await page.locator('img[src$="/25.png"]').first().waitFor();
	remember('game icon can be customised');
	await page.getByRole('button', { name: 'Editing' }).click();

	console.log('\nbackup with images');
	await page.getByRole('button', { name: 'Settings and data' }).click();
	const [mediaDownload] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: /Export backup/ }).click()
	]);
	const backupFilename = mediaDownload.suggestedFilename();
	if (!/^pkmn-tracker-\d{4}-\d{2}-\d{2}\.zip$/.test(backupFilename)) {
		throw new Error(`unexpected backup filename: ${backupFilename}`);
	}
	const backupPath = await mediaDownload.path();
	const zipEntries = unzipSync(new Uint8Array(readFileSync(backupPath)));
	const mediaFiles = Object.keys(zipEntries).filter((name) => name.startsWith('media/'));
	if (mediaFiles.length !== 2) {
		throw new Error(`backup should include 2 image files, found ${mediaFiles.length}`);
	}
	const manifestBytes = zipEntries['manifest.json'];
	if (!manifestBytes) throw new Error('backup is missing manifest.json');
	const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
	if (!Array.isArray(manifest.media) || manifest.media.length !== 2) {
		throw new Error('backup manifest did not list the images');
	}
	remember('backup includes memory images');

	const [dataDownload] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: /Export data only/ }).click()
	]);
	const dataOnlyFilename = dataDownload.suggestedFilename();
	if (!/^pkmn-tracker-\d{4}-\d{2}-\d{2}\.json$/.test(dataOnlyFilename)) {
		throw new Error(`unexpected data-only filename: ${dataOnlyFilename}`);
	}
	const dataOnly = JSON.parse(readFileSync(await dataDownload.path(), 'utf8'));
	if ('media' in dataOnly) throw new Error('data-only export should not include images');
	remember('data-only export omits images');

	await page.getByRole('button', { name: 'Reset everything' }).click();
	await page
		.getByRole('dialog', { name: 'Reset all data?' })
		.getByRole('button', { name: 'Reset everything' })
		.click();
	await page.goto(BASE);
	await page.getByRole('heading', { name: /Start your Pokémon journey/ }).waitFor();
	await page.setInputFiles('input[type="file"]', backupPath);
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: /Pokémon Red Version/ }).click();
	await page.getByText('Elite Four team').waitFor();
	await page.getByText('Diploma').waitFor();
	await page.locator('img[src^="blob:"]').first().waitFor();
	const restoredOrder = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		return data.generations[0].games[0].memories.map(
			/** @param {{ caption: string }} memory */
			(memory) => memory.caption
		);
	});
	if (restoredOrder[0] !== 'Diploma' || restoredOrder[1] !== 'Elite Four team') {
		throw new Error('memory order was not preserved by the backup');
	}
	remember('backup restores memory images and their order');

	const restoredOak = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const unown = data?.generations?.[0]?.unown;
		return {
			sections: data?.generations?.[0]?.oak?.sections?.length ?? 0,
			entries: data?.generations?.[0]?.oak?.sections?.[0]?.entries?.length ?? 0,
			unownSections: unown?.sections?.length ?? 0,
			unownEntries:
				unown?.sections?.reduce(
					/** @param {number} sum @param {{ entries?: unknown[] }} section */
					(sum, section) => sum + (section.entries?.length ?? 0),
					0
				) ?? 0,
			unownCaught: unown?.sections?.[0]?.entries?.[0]?.caught ?? false
		};
	});
	if (
		restoredOak.sections !== 10 ||
		restoredOak.entries !== 3 ||
		restoredOak.unownSections !== 2 ||
		restoredOak.unownEntries !== 4 ||
		restoredOak.unownCaught !== true
	) {
		throw new Error('Oak and Unown trackers were not preserved by the backup');
	}
	remember('backup restores the oak and unown trackers');

	await page.getByRole('button', { name: 'Elite Four team' }).click();
	const viewer = page.getByRole('dialog', { name: 'Elite Four team' });
	await viewer.locator('img[src^="blob:"]').waitFor();
	if (!(await viewer.getByRole('button', { name: 'Next memory' }).isDisabled())) {
		throw new Error('next should be disabled on the last memory');
	}
	if (await viewer.getByRole('button', { name: 'Previous memory' }).isDisabled()) {
		throw new Error('previous should be enabled on the last memory');
	}

	await page.keyboard.press('ArrowRight');
	await page.waitForTimeout(300);
	if ((await page.getByRole('dialog', { name: 'Diploma' }).count()) > 0) {
		throw new Error('right arrow wrapped to the first memory');
	}
	await viewer.locator('img[src^="blob:"]').waitFor();

	await page.evaluate(() => {
		const dialog = document.querySelector('[role="dialog"]');
		if (!dialog) return;
		const w = /** @type {any} */ (window);
		w.__memoryFlash = false;
		const observer = new MutationObserver(() => {
			if (!dialog.querySelector('img[src^="blob:"]')) w.__memoryFlash = true;
		});
		observer.observe(dialog, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['src']
		});
		w.__memoryObserver = observer;
	});

	await page.keyboard.press('ArrowLeft');
	const diplomaViewer = page.getByRole('dialog', { name: 'Diploma' });
	await diplomaViewer.locator('img[src^="blob:"]').waitFor();
	const flashed = await page.evaluate(() => {
		const w = /** @type {any} */ (window);
		w.__memoryObserver?.disconnect();
		return Boolean(w.__memoryFlash);
	});
	if (flashed) throw new Error('memory viewer flashed while changing images');
	if (!(await diplomaViewer.getByRole('button', { name: 'Previous memory' }).isDisabled())) {
		throw new Error('previous should be disabled on the first memory');
	}
	if (await diplomaViewer.getByRole('button', { name: 'Next memory' }).isDisabled()) {
		throw new Error('next should be enabled on the first memory');
	}
	remember('arrow keys navigate memories without wrapping or flashing');

	await page.keyboard.press('ArrowRight');
	const viewerAgain = page.getByRole('dialog', { name: 'Elite Four team' });
	await viewerAgain.locator('img[src^="blob:"]').waitFor();
	remember('arrow keys move forward and backward');

	await viewerAgain.getByRole('button', { name: 'Close' }).click();
	remember('memory viewer opens');

	await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.getByText('247H 17M').first().waitFor();
	remember('grand total playtime (247H 17M)');

	console.log('\nheaders + 404');
	await page.goto(`${BASE}/gen/does-not-exist`);
	await page.getByRole('heading', { name: 'Generation not found' }).waitFor();
	remember('unknown generation shows a friendly 404');

	await page.goto(BASE);
	const themeButton = page.getByRole('button', { name: /^Theme:/ });
	for (let attempt = 0; attempt < 3; attempt += 1) {
		if (((await themeButton.getAttribute('aria-label')) ?? '').includes('Auto')) break;
		await themeButton.click();
	}
	if ((await page.evaluate(() => localStorage.getItem('pkmn-theme'))) !== null) {
		throw new Error('auto theme should not be stored');
	}
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
	await page.emulateMedia({ colorScheme: 'light' });
	await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
	await themeButton.click();
	if ((await themeButton.getAttribute('aria-label')) !== 'Theme: Light') {
		throw new Error('theme toggle did not move from auto to light');
	}
	await themeButton.click();
	await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
	if ((await page.evaluate(() => localStorage.getItem('pkmn-theme'))) !== 'dark') {
		throw new Error('explicit dark theme was not stored');
	}
	remember('theme follows system until explicitly set');

	console.log('\nmobile layout');
	const mobilePage = await context.newPage();
	await mobilePage.setViewportSize({ width: 320, height: 800 });
	await mobilePage.goto(BASE);
	await mobilePage.getByRole('heading', { name: 'Your journey' }).waitFor();
	const viewportMeta = await mobilePage.locator('meta[name="viewport"]').getAttribute('content');
	if (!viewportMeta?.includes('width=device-width')) {
		throw new Error('viewport meta is not device-width');
	}
	remember('mobile viewport uses the device width');

	const mobileIds = await mobilePage.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null');
		const generation = data?.generations?.[0];
		return { gen: generation?.id, game: generation?.games?.[0]?.id };
	});
	const mobileRoutes = [
		'/',
		`/gen/${mobileIds.gen}`,
		`/gen/${mobileIds.gen}/${mobileIds.game}`,
		`/gen/${mobileIds.gen}/oak`,
		`/gen/${mobileIds.gen}/oak?tab=unown`,
		'/changelog',
		'/about'
	];
	for (const route of mobileRoutes) {
		await mobilePage.goto(BASE + route);
		await mobilePage.waitForTimeout(250);
		const overflow = await mobilePage.evaluate(
			() => document.documentElement.scrollWidth > document.documentElement.clientWidth
		);
		if (overflow) throw new Error(`horizontal overflow at ${route}`);
	}
	await mobilePage.close();
	remember('mobile pages have no horizontal overflow at 320px');

	if (jsErrors.length) {
		throw new Error(`JavaScript errors during the run:\n${jsErrors.join('\n')}`);
	}
	remember('no JavaScript errors');

	console.log(`\nAll ${passed} checks passed.\n`);
} catch (error) {
	console.error(`\nSmoke test failed: ${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = 1;
} finally {
	await browser?.close();
	server?.kill('SIGTERM');
}
