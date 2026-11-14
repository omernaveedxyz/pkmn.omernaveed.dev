import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4174;
const BASE = `http://localhost:${PORT}`;
const OUT = process.env.SHOT_DIR ?? 'screenshots';

mkdirSync(OUT, { recursive: true });

const server = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], {
	stdio: 'ignore'
});

for (let attempt = 0; attempt < 80; attempt += 1) {
	try {
		const response = await fetch(BASE);
		if (response.ok) break;
	} catch {
		/* not up yet */
	}
	await sleep(250);
}

const browser = await chromium.launch();

try {
	// Onboarding (fresh state)
	const fresh = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const freshPage = await fresh.newPage();
	await freshPage.goto(BASE);
	await freshPage.getByRole('heading', { name: /Start your Pokémon journey/ }).waitFor();
	await freshPage.screenshot({ path: `${OUT}/01-onboarding.png` });
	await fresh.close();

	// Imported data
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	await page.goto(BASE);
	await page.setInputFiles('input[type="file"]', 'data-backup/gen1.json');
	await page.getByRole('heading', { name: 'Your journey' }).waitFor();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${OUT}/02-dashboard.png`, fullPage: true });

	await page.getByRole('link', { name: 'Generation 1' }).click();
	await page.getByRole('link', { name: /Pokémon Red Version/ }).waitFor();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${OUT}/03-generation.png`, fullPage: true });

	await page.getByRole('link', { name: /Pokémon Red Version/ }).click();
	await page.getByText('Pre-Badge 1 (Caught 29)').waitFor();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${OUT}/04-game-red.png`, fullPage: true });

	await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
	await page.getByRole('button', { name: 'Switch to dark theme' }).click();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${OUT}/05-dashboard-dark.png`, fullPage: true });
	await context.close();

	// Mobile
	const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
	const mobilePage = await mobile.newPage();
	await mobilePage.goto(BASE);
	await mobilePage.setInputFiles('input[type="file"]', 'data-backup/gen1.json');
	await mobilePage.getByRole('heading', { name: 'Your journey' }).waitFor();
	await mobilePage.getByRole('link', { name: 'Generation 1' }).click();
	await mobilePage.getByRole('link', { name: /Pokémon Yellow Version/ }).click();
	await mobilePage.getByText('Get all eight gym badges').waitFor();
	await mobilePage.waitForTimeout(400);
	await mobilePage.screenshot({ path: `${OUT}/06-mobile-game.png`, fullPage: true });
	await mobile.close();

	console.log(`Screenshots written to ${OUT}`);
} finally {
	await browser.close();
	server.kill('SIGTERM');
}
