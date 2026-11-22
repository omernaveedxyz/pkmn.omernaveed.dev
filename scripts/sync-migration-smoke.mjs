/**
 * Verifies the one-time KV -> Durable Object migration.
 *
 * Seeds a local KV namespace in the old layout, starts the sync Worker, then
 * checks that the manifest, document, images and last-seen data are copied
 * into SQLite on first access. The test deletes its group at the end.
 *
 *   pnpm smoke:migration
 */
// @ts-nocheck
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8788;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const GROUP = 'SeedTestGroupAAA1234567890';
const persist = mkdtempSync(join(tmpdir(), 'pkmn-sync-seed-'));
const files = join(persist, 'files');
mkdirSync(files);

const png = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

async function main() {
	const signing = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
		'sign',
		'verify'
	]);
	const privateJwk = await crypto.subtle.exportKey('jwk', signing.privateKey);
	const publicJwk = await crypto.subtle.exportKey('jwk', signing.publicKey);
	const device = {
		id: 'SeedDeviceAAAAAAAAAAAA',
		name: 'Seed device',
		status: 'approved',
		signingPublicKey: publicJwk,
		wrappingPublicKey: { kty: 'EC', crv: 'P-256', x: 'AA', y: 'BB' },
		addedAt: new Date().toISOString(),
		approvedAt: new Date().toISOString(),
		approvedBy: 'SeedDeviceAAAAAAAAAAAA'
	};
	const doc = { version: 3, iv: 'aXY=', ciphertext: 'Y2lwaGVy' };
	const manifest = {
		groupId: GROUP,
		version: 7,
		createdAt: new Date().toISOString(),
		codeHash: 'hash',
		codeExpiresAt: new Date(Date.now() + 60_000).toISOString(),
		devices: [device],
		doc
	};

	const put = (key, value) => {
		const file = join(files, key.replace(/[^A-Za-z0-9_-]/g, '_'));
		writeFileSync(file, value);
		execFileSync(
			'npx',
			[
				'--yes',
				'wrangler@4.161.0',
				'kv',
				'key',
				'put',
				key,
				'--path',
				file,
				'--binding',
				'SYNC_KV',
				'--local',
				'--persist-to',
				persist,
				'--config',
				'sync-worker/wrangler.toml'
			],
			{ stdio: 'ignore' }
		);
	};

	put(`manifest:${GROUP}`, JSON.stringify(manifest));
	put(`images:${GROUP}`, JSON.stringify({ 'seed-image': 'seed-hash' }));
	put(`image:${GROUP}:seed-image`, png);
	put(`seen:${GROUP}:${device.id}`, String(Date.now() - 1000));

	const worker = spawn(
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
			String(PORT),
			'--persist-to',
			persist
		],
		{ stdio: 'ignore' }
	);

	try {
		for (let attempt = 0; attempt < 120; attempt += 1) {
			try {
				if ((await fetch(ORIGIN)).ok) break;
			} catch {
				/* wait */
			}
			await sleep(250);
		}

		const encoder = new TextEncoder();
		const toBase64Url = (bytes) => {
			const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
			let binary = '';
			for (let i = 0; i < view.length; i += 0x8000) {
				binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
			}
			return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
		};
		const hashBytes = async (bytes) =>
			toBase64Url(await crypto.subtle.digest('SHA-256', bytes));
		const signed = async (method, path) => {
			const timestamp = new Date().toISOString();
			const bodyHash = await hashBytes(new Uint8Array());
			const key = await crypto.subtle.importKey(
				'jwk',
				privateJwk,
				{ name: 'ECDSA', namedCurve: 'P-256' },
				false,
				['sign']
			);
			const signature = toBase64Url(
				await crypto.subtle.sign(
					{ name: 'ECDSA', hash: 'SHA-256' },
					key,
					encoder.encode(`${method}\n${path}\n${timestamp}\n${bodyHash}`)
				)
			);
			return {
				'x-sync-device': device.id,
				'x-sync-timestamp': timestamp,
				'x-sync-signature': signature
			};
		};

		const manifestPath = `/sync/manifest?groupId=${GROUP}`;
		let response = await fetch(ORIGIN + manifestPath, {
			headers: await signed('GET', manifestPath)
		});
		if (!response.ok) throw new Error(`manifest ${response.status}: ${await response.text()}`);
		const { manifest: seeded } = await response.json();
		if (seeded.devices.length !== 1) throw new Error('manifest devices were not seeded');
		if (!seeded.devices[0].lastSeenAt) throw new Error('last seen was not seeded');
		console.log('  ✓ manifest and seen migrated');

		const docPath = `/sync/doc?groupId=${GROUP}`;
		response = await fetch(ORIGIN + docPath, { headers: await signed('GET', docPath) });
		const { doc: seededDoc } = await response.json();
		if (seededDoc?.version !== 3) throw new Error('document was not migrated');
		console.log('  ✓ document migrated');

		const imagesPath = `/sync/images?groupId=${GROUP}`;
		response = await fetch(ORIGIN + imagesPath, { headers: await signed('GET', imagesPath) });
		const { images } = await response.json();
		if (images['seed-image'] !== 'seed-hash') throw new Error('image index was not migrated');
		const imagePath = `/sync/image?groupId=${GROUP}&imageId=seed-image`;
		response = await fetch(ORIGIN + imagePath, { headers: await signed('GET', imagePath) });
		const bytes = Buffer.from(await response.arrayBuffer());
		if (!bytes.equals(png)) throw new Error('image bytes were not migrated');
		console.log('  ✓ image migrated');

		const deletePath = `/sync/delete-group?groupId=${GROUP}`;
		response = await fetch(ORIGIN + deletePath, {
			method: 'POST',
			headers: await signed('POST', deletePath)
		});
		if (!response.ok) throw new Error('delete-group failed');
		response = await fetch(ORIGIN + manifestPath, {
			headers: await signed('GET', manifestPath)
		});
		if (response.status !== 404) throw new Error(`expected 404 after delete, got ${response.status}`);
		console.log('  ✓ delete-group removed the group and blocked re-seeding');
		console.log('\nMigration test passed.\n');
	} finally {
		worker.kill('SIGTERM');
		rmSync(persist, { recursive: true, force: true });
	}
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
