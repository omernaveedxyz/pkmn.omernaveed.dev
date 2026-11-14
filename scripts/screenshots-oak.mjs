import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4175;
const BASE = `http://localhost:${PORT}`;
const OUT = 'screenshots/oak';
mkdirSync(OUT, { recursive: true });

const server = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], {
	stdio: 'ignore'
});
for (let attempt = 0; attempt < 80; attempt += 1) {
	try {
		if ((await fetch(BASE)).ok) break;
	} catch {
		/* not up */
	}
	await sleep(250);
}

const browser = await chromium.launch();
try {
	const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
	const page = await context.newPage();
	await page.goto(BASE);
	await page.setInputFiles('input[type="file"]', 'data-backup/gen1.json');
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: 'Set up' }).click();
	await page.getByRole('button', { name: /Start with section template/ }).click();
	await page.getByText('Pre-Badge 1', { exact: true }).waitFor();
	await page.screenshot({ path: `${OUT}/01-oak-template-empty.png`, fullPage: true });

	await page.getByRole('button', { name: 'Add Pokémon' }).first().click();
	const picker = page.getByRole('dialog', { name: 'Add Pokémon to Pre-Badge 1' });
	await picker.getByRole('button', { name: 'Paste list' }).click();
	const names = [
		'Bulbasaur', 'Ivysaur', 'Venusaur', 'Charmander', 'Charmeleon', 'Charizard',
		'Squirtle', 'Wartortle', 'Blastoise', 'Caterpie', 'Metapod', 'Butterfree',
		'Weedle', 'Kakuna', 'Beedrill', 'Pidgey', 'Pidgeotto', 'Pidgeot',
		'Rattata', 'Raticate', 'Spearow', 'Fearow', 'Ekans', 'Arbok'
	];
	await picker.getByLabel(/Names or dex numbers/).fill(names.join(', '));
	await picker.getByRole('button', { name: 'Add 24 Pokémon' }).click();
	await page.getByRole('button', { name: 'Bulbasaur' }).waitFor();

	for (const name of ['Bulbasaur', 'Caterpie', 'Pidgey', 'Rattata']) {
		await page.getByRole('button', { name }).click();
	}
	await page
		.getByRole('button', { name: 'Metapod' })
		.locator('..')
		.getByTitle('Toggle needs-evolution')
		.click();
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${OUT}/02-oak-section-grid.png`, fullPage: true });

	await page.getByRole('button', { name: 'Add Pokémon' }).first().click();
	const qaPicker = page.getByRole('dialog', { name: 'Add Pokémon to Pre-Badge 1' });
	await qaPicker.getByLabel('Search Pokémon').fill('Bulbasaur');
	await qaPicker.getByText('Added').first().waitFor();
	await page.screenshot({ path: `${OUT}/04-picker-grayscale.png` });
	await qaPicker.getByRole('button', { name: 'Done' }).click();

	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const qaSection = page.locator('section').filter({ hasText: 'Pre-Badge 1' }).first();
	await qaSection.getByRole('button', { name: 'Select tiles' }).click();
	await qaSection.getByRole('button', { name: 'Select all' }).click();
	await page.waitForTimeout(300);
	await page.screenshot({ path: `${OUT}/05-bulk-assign.png` });

	await page.getByRole('button', { name: 'Switch to dark theme' }).click();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${OUT}/03-oak-section-grid-dark.png`, fullPage: true });

	console.log(`Screenshots written to ${OUT}`);
} finally {
	await browser.close();
	server.kill('SIGTERM');
}
