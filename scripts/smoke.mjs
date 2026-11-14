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
	const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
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

	console.log('\nonboarding + example template');
	await page.goto(BASE);
	await page.getByRole('heading', { name: /Start your Pokémon journey/ }).waitFor();
	remember('first visit shows onboarding');

	await page.getByRole('button', { name: /Load example template/ }).click();
	await page.getByText('Example Generation').first().waitFor();
	remember('example template loads');

	await page.getByRole('link', { name: 'Example Generation' }).click();
	await page.getByRole('heading', { name: 'Example Generation' }).waitFor();
	remember('generation page renders');

	await page.getByRole('link', { name: /Example Game A/ }).click();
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

	const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null'));
	if (!stored) throw new Error('nothing was persisted to localStorage');
	remember('state persisted to localStorage');

	await page.reload();
	await page.getByRole('button', { name: /^Mark "Collect every item in the region" as not done$/ }).waitFor();
	await page.getByText('Oct 4, 2026').waitFor();
	remember('completion and edited date survive reload');

	await page.getByRole('link', { name: /Changelog/ }).click();
	await page.getByText('Completed Collect every item in the region in Example Game A').waitFor();
	await page.getByText('Oct 4, 2026').first().waitFor();
	remember('changelog auto-entry created and follows the edited date');

	console.log('\nchangelog editing + deferred state');
	await page.goto(BASE);
	await page.getByRole('link', { name: 'Example Generation' }).click();
	await page.getByRole('link', { name: /Example Game B/ }).click();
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
	if (!/^pkmn-tracker-\d{4}-\d{2}-\d{2}\.json$/.test(filename)) {
		throw new Error(`unexpected export filename: ${filename}`);
	}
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

	const summary = await page.evaluate(() => JSON.parse(localStorage.getItem('pkmn-tracker-data') ?? 'null'));
	if (summary?.generations?.length !== 1 || summary.generations[0].games.length !== expectedGames) {
		throw new Error('imported data does not match the backup');
	}
	remember('imported data matches the backup');

	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: /Pokémon Red Version/ }).waitFor();
	remember('generation overview lists all games');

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

	await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.getByText('247H 17M').first().waitFor();
	remember('grand total playtime (247H 17M)');

	console.log('\nheaders + 404');
	await page.goto(`${BASE}/gen/does-not-exist`);
	await page.getByRole('heading', { name: 'Generation not found' }).waitFor();
	remember('unknown generation shows a friendly 404');

	await page.goto(BASE);
	await page.getByRole('button', { name: 'Switch to dark theme' }).click();
	const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
	if (!dark) throw new Error('dark mode did not apply');
	remember('dark mode toggles');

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
