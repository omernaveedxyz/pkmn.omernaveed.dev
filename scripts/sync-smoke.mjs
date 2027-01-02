/**
 * Two-device sync smoke test.
 *
 * By default it runs the sync Worker and `wrangler pages dev` locally, then
 * drives two isolated browser contexts through setup, pairing, approval,
 * document/image sync, pairing-code rotation, and device removal.
 *
 * Set SYNC_BASE_URL to exercise a deployed instance instead.
 *
 *   pnpm build && pnpm smoke:sync
 *   SYNC_BASE_URL=https://pkmn.omernaveed.dev node scripts/sync-smoke.mjs
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4195;
const SYNC_PORT = 8787;
const REMOTE = process.env.SYNC_BASE_URL?.replace(/\/$/, '');
const BASE = REMOTE ?? `http://localhost:${PORT}`;
const SYNC_ORIGIN = `http://127.0.0.1:${SYNC_PORT}`;

if (!REMOTE && !existsSync('build/index.html')) {
	console.error('build/ is missing — run `pnpm build` first.');
	process.exit(1);
}

const syncWorker = REMOTE
	? null
	: spawn(
			'npx',
			[
				'--yes',
				'wrangler@4.161.0',
				'dev',
				'--config',
				'sync-worker/wrangler.toml',
				'--ip',
				'127.0.0.1',
				'--port',
				String(SYNC_PORT)
			],
			{ stdio: 'ignore' }
		);

const server = REMOTE
	? null
	: spawn(
			'npx',
			[
				'--yes',
				'wrangler@4.161.0',
				'pages',
				'dev',
				'build',
				'--port',
				String(PORT),
				'--binding',
				`SYNC_ORIGIN=${SYNC_ORIGIN}`
			],
			{ stdio: 'ignore' }
		);

if (!REMOTE) {
	for (let attempt = 0; attempt < 120; attempt += 1) {
		try {
			if ((await fetch(SYNC_ORIGIN)).ok) break;
		} catch {
			/* wait for the sync worker */
		}
		await sleep(250);
	}
	for (let attempt = 0; attempt < 80; attempt += 1) {
		try {
			if ((await fetch(BASE)).ok) break;
		} catch {
			/* wait for wrangler pages */
		}
		await sleep(250);
	}
}

const encoder = new TextEncoder();

/** @param {Uint8Array | ArrayBuffer} bytes */
function toBase64Url(bytes) {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let binary = '';
	for (let offset = 0; offset < view.length; offset += 0x8000) {
		binary += String.fromCharCode(...view.subarray(offset, offset + 0x8000));
	}
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @param {Uint8Array} bytes */
async function sha256Base64Url(bytes) {
	const view = new Uint8Array(bytes);
	return toBase64Url(await crypto.subtle.digest('SHA-256', view.buffer));
}

/**
 * Removes the test group from the Durable Object so repeated runs do not leave
 * data (or consume quota) behind.
 * @param {import('playwright').Page} page
 */
async function deleteTestGroup(page) {
	if (!REMOTE) return true;
	const config = await page.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const request = indexedDB.open('pkmn-tracker-sync', 1);
				request.onerror = () => reject(request.error);
				request.onsuccess = () => {
					const database = request.result;
					const get = database.transaction('state', 'readonly').objectStore('state').get('config');
					get.onsuccess = () => resolve(get.result ?? null);
					get.onerror = () => reject(get.error);
				};
			})
	);
	if (!config?.groupId || !config?.deviceId || !config?.signingPrivateKey) return false;

	const timestamp = new Date().toISOString();
	const path = `/sync/delete-group?groupId=${encodeURIComponent(config.groupId)}`;
	const bodyHash = await sha256Base64Url(new Uint8Array());
	const material = encoder.encode(`POST\n${path}\n${timestamp}\n${bodyHash}`);
	const key = await crypto.subtle.importKey(
		'jwk',
		config.signingPrivateKey,
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);
	const signature = toBase64Url(
		await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new Uint8Array(material).buffer)
	);
	const response = await fetch(`${BASE}${path}`, {
		method: 'POST',
		headers: {
			'x-sync-device': config.deviceId,
			'x-sync-timestamp': timestamp,
			'x-sync-signature': signature
		}
	});
	return response.ok;
}

const browser = await chromium.launch();
/** @type {import('playwright').Page | undefined} */
let pageA;
let cleanedUp = !REMOTE;
/** @type {string[]} */
const errors = [];
/** @param {import('playwright').Page} page @param {string} label */
function watch(page, label) {
	page.on('pageerror', (error) => errors.push(`${label}: ${String(error)}`));
	page.on('console', (message) => {
		if (message.type() !== 'error') return;
		// A removed device is expected to get a 403 on its next sync.
		if (/403/.test(message.text())) return;
		// Cloudflare Insights is blocked in some CI/sandbox networks.
		if (/ERR_/.test(message.text())) return;
		// Local `wrangler pages dev` cannot host the separate Durable Object
		// Worker, so realtime falls back to polling during the local test.
		if (!REMOTE && /WebSocket/.test(message.text())) return;
		errors.push(`${label} console: ${message.text()}`);
	});
}

try {
	const a = await browser.newContext({
		viewport: { width: 1280, height: 900 },
		colorScheme: 'light'
	});
	const b = await browser.newContext({
		viewport: { width: 390, height: 844 },
		colorScheme: 'light',
		isMobile: true,
		hasTouch: true
	});
	pageA = await a.newPage();
	const pageB = await b.newPage();
	watch(pageA, 'A');
	watch(pageB, 'B');
	/** @type {string[]} */
	const liveSockets = [];
	/** @param {import('playwright').Page} page @param {string} label */
	function watchLive(page, label) {
		page.on('websocket', (socket) => {
			if (socket.url().includes('/sync/live')) liveSockets.push(`${label}:${socket.url()}`);
		});
	}
	watchLive(pageA, 'A');
	watchLive(pageB, 'B');

	await pageA.goto(BASE, { waitUntil: 'domcontentloaded' });
	await pageA.getByRole('button', { name: /Load example template/ }).click();
	await pageA.getByText('Example Generation').first().waitFor();
	console.log('  ✓ device A has local data');

	await pageA.getByRole('button', { name: 'Settings and data' }).click();
	await pageA.getByRole('button', { name: /Set up sync on this device/ }).click();
	await pageA.getByText(/#sync=/).waitFor({ timeout: 30_000 });
	const pairingUrl = (await pageA.getByText(/#sync=/).textContent())?.trim();
	if (!pairingUrl) throw new Error('no pairing URL was generated');
	console.log('  ✓ device A created a sync group');

	// Opening the QR link should open Settings and prefill the pairing code.
	await pageB.goto(pairingUrl, { waitUntil: 'domcontentloaded' });
	await pageB.getByRole('dialog', { name: 'Settings & data' }).waitFor();
	await pageB.getByRole('button', { name: 'Pair device' }).click();
	await pageB.getByText(/Waiting for an existing device/).waitFor({ timeout: 30_000 });
	console.log('  ✓ device B joined and is waiting for approval');

	// Manifest writes can take a few seconds to become visible from another colo.
	for (let attempt = 0; attempt < 18; attempt += 1) {
		const syncButton = pageA.getByRole('button', { name: 'Sync now' });
		if (await syncButton.isEnabled()) await syncButton.click();
		if (await pageA.getByText('Waiting for approval').isVisible().catch(() => false)) break;
		await pageA.waitForTimeout(5000);
	}
	await pageA.getByText('Waiting for approval').waitFor({ timeout: 30_000 });
	await pageA.getByRole('button', { name: 'Approve' }).click();
	console.log('  ✓ device A approved device B');

	await pageB.getByText(/This device was approved/).waitFor({ timeout: 60_000 });
	await pageB.getByText('Up to date').waitFor({ timeout: 60_000 });
	await pageB.getByRole('dialog', { name: 'Settings & data' }).getByRole('button', { name: 'Close' }).click();
	await pageB.getByText('Example Generation').first().waitFor({ timeout: 60_000 });
	console.log('  ✓ device B received the initial document');

	// Add a memory on A; verify it and its image arrive on B.
	await pageA.getByRole('dialog', { name: 'Settings & data' }).getByRole('button', { name: 'Close' }).click();
	await pageA.getByRole('link', { name: 'Example Generation II' }).click();
	await pageA.getByRole('link', { name: /Pokémon Crystal Version/ }).click();
	await pageA.getByRole('button', { name: 'Add memory' }).click();
	const memoryDialog = pageA.getByRole('dialog', { name: 'Add memory' });
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
		'base64'
	);
	await memoryDialog.locator('input[type="file"]').setInputFiles({
		name: 'sync.png',
		mimeType: 'image/png',
		buffer: png
	});
	await memoryDialog.getByLabel('Caption').fill('Synced memory');
	await memoryDialog.getByRole('button', { name: 'Add memory' }).click();
	await pageA.getByText('Synced memory').waitFor();

	await pageA.getByRole('button', { name: 'Settings and data' }).click();
	await pageA.getByRole('button', { name: 'Sync now' }).click();
	await pageA.getByText('Up to date').waitFor({ timeout: 60_000 });
	await pageA.getByRole('dialog', { name: 'Settings & data' }).getByRole('button', { name: 'Close' }).click();

	await pageB.getByRole('button', { name: 'Settings and data' }).click();
	await pageB.getByRole('button', { name: 'Sync now' }).click();
	await pageB.getByText('Up to date').waitFor({ timeout: 60_000 });
	await pageB.getByRole('dialog', { name: 'Settings & data' }).getByRole('button', { name: 'Close' }).click();
	await pageB.getByRole('link', { name: 'Example Generation II' }).click();
	await pageB.getByRole('link', { name: /Pokémon Crystal Version/ }).click();
	await pageB.getByText('Synced memory').waitFor({ timeout: 60_000 });
	await pageB.waitForFunction(
		() => Boolean(document.querySelector('img[src^="blob:"]')),
		undefined,
		{ timeout: 60_000 }
	);
	console.log('  ✓ memory metadata and image synced to device B');

	if (REMOTE) {
		await pageA.waitForTimeout(1500);
		if (liveSockets.length < 2) throw new Error('Realtime WebSocket connections did not open');
		const started = Date.now();
		await pageA
			.getByRole('button', { name: /^Mark "Collect every item in the region" as done$/ })
			.click();
		await pageB
			.getByRole('button', { name: /^Mark "Collect every item in the region" as not done$/ })
			.waitFor({ timeout: 5000 });
		const latency = Date.now() - started;
		if (latency > 3000) throw new Error(`Realtime edit took ${latency}ms`);
		console.log(`  ✓ realtime edit reached device B in ${latency}ms`);
	}

	// Rotating the pairing code must not remove existing devices.
	await pageA.getByRole('button', { name: 'Settings and data' }).click();
	await pageA.getByRole('button', { name: /Rotate code|Generate code/ }).click();
	await pageA.waitForTimeout(1500);
	const rotatedUrl = (await pageA.getByText(/#sync=/).allTextContents())
		.map((value) => value.trim())
		.find((value) => value !== pairingUrl);
	if (!rotatedUrl) throw new Error('pairing code did not rotate');
	const deviceNamesAfterRotate = await pageA
		.getByText('Synced devices')
		.locator('..')
		.innerText();
	if (!deviceNamesAfterRotate.includes('Chrome on macOS')) {
		throw new Error('rotating the pairing code removed existing devices');
	}
	console.log('  ✓ pairing code rotated without removing devices');

	await pageA.getByRole('button', { name: 'Remove' }).last().click();
	await pageA
		.getByRole('dialog', { name: /Remove Chrome on macOS/ })
		.getByRole('button', { name: 'Remove device' })
		.click();
	await pageA.waitForTimeout(1000);
	if ((await pageA.getByRole('button', { name: 'Remove' }).count()) !== 0) {
		throw new Error('device removal did not update the list');
	}
	console.log('  ✓ device B removed from the sync list');

	await pageB.getByRole('button', { name: 'Settings and data' }).click();
	await pageB.getByRole('button', { name: 'Sync now' }).click();
	await pageB.getByText('Sync error').waitFor({ timeout: 15_000 });
	const revokedText = await pageB
		.getByRole('dialog', { name: 'Settings & data' })
		.innerText();
	if (!/not allowed|error/i.test(revokedText)) {
		throw new Error('device B did not report revoked access');
	}
	console.log('  ✓ removed device can no longer sync');

	if (REMOTE) {
		cleanedUp = await deleteTestGroup(pageA).catch((error) => {
			console.error('  ! test group cleanup failed', error);
			return false;
		});
		if (!cleanedUp) throw new Error('could not delete the test sync group');
		console.log('  ✓ test sync group deleted');
	}

	if (errors.length) throw new Error(`Console errors:\n${errors.join('\n')}`);
	console.log('\nSync smoke test passed.\n');
} catch (error) {
	console.error(`\nSync smoke test failed: ${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = 1;
} finally {
	if (REMOTE && pageA && !cleanedUp) {
		try {
			cleanedUp = await deleteTestGroup(pageA);
			if (cleanedUp) console.log('  ✓ test sync group deleted during cleanup');
		} catch {
			/* best effort */
		}
	}
	await browser.close();
	server?.kill('SIGTERM');
	syncWorker?.kill('SIGTERM');
}
