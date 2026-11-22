/**
 * Minimal accountless sync API for the personal Pokémon tracker.
 *
 * KV layout:
 *   manifest:<groupId>          JSON manifest (devices, pairing code, encrypted doc)
 *   images:<groupId>            JSON { [imageId]: hash }
 *   image:<groupId>:<imageId>   encrypted image bytes
 *   seen:<groupId>:<deviceId>   last-seen timestamp
 *
 * The server never sees tracker data or images in plaintext.
 */

const encoder = new TextEncoder();
const MAX_CLOCK_SKEW = 5 * 60 * 1000;
const SEEN_THROTTLE = 15 * 60 * 1000;

function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

function fail(message, status = 400) {
	return json({ error: message }, status);
}

function toBase64(bytes) {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let binary = '';
	for (let offset = 0; offset < view.length; offset += 0x8000) {
		binary += String.fromCharCode(...view.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

function toBase64Url(bytes) {
	return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
	const padded = value.replace(/-/g, '+').replace(/_/g, '/');
	const suffix = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
	const binary = atob(padded + suffix);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
	return bytes;
}

async function sha256Base64Url(bytes) {
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return toBase64Url(digest);
}

function manifestKey(groupId) {
	return `manifest:${groupId}`;
}
function imagesKey(groupId) {
	return `images:${groupId}`;
}
function imageKey(groupId, imageId) {
	return `image:${groupId}:${imageId}`;
}
function seenKey(groupId, deviceId) {
	return `seen:${groupId}:${deviceId}`;
}

function roomStub(env, groupId) {
	if (!env.SYNC_ROOMS) return null;
	try {
		return env.SYNC_ROOMS.get(env.SYNC_ROOMS.idFromName(groupId));
	} catch {
		return null;
	}
}

async function notifyRoom(env, groupId, message) {
	const stub = roomStub(env, groupId);
	if (!stub) return;
	try {
		await stub.fetch('https://sync-room/broadcast', {
			method: 'POST',
			body: JSON.stringify(message)
		});
	} catch (error) {
		console.error('sync room notify failed', error);
	}
}

async function readJson(request) {
	try {
		return await request.json();
	} catch {
		return null;
	}
}

async function getManifest(env, groupId) {
	const raw = await env.SYNC_KV.get(manifestKey(groupId), { cacheTtl: 30 });
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

async function putManifest(env, manifest) {
	await env.SYNC_KV.put(manifestKey(manifest.groupId), JSON.stringify(manifest));
}

async function touchSeen(env, groupId, deviceId) {
	const key = seenKey(groupId, deviceId);
	const last = Number((await env.SYNC_KV.get(key)) ?? 0);
	if (Date.now() - last > SEEN_THROTTLE) {
		await env.SYNC_KV.put(key, String(Date.now()));
	}
}

async function manifestWithSeen(env, manifest) {
	const { doc: _doc, ...publicManifest } = manifest;
	const devices = await Promise.all(
		publicManifest.devices.map(async (device) => {
			const seen = await env.SYNC_KV.get(seenKey(publicManifest.groupId, device.id));
			return seen ? { ...device, lastSeenAt: new Date(Number(seen)).toISOString() } : device;
		})
	);
	return { ...publicManifest, devices };
}

/**
 * Verifies the ECDSA signature headers. Returns { device, body } or { response }.
 */
async function verifyRequest(context, manifest, statuses) {
	const request = context.request;
	const url = new URL(request.url);
	const path = `${url.pathname}${url.search}`;
	const deviceId = request.headers.get('x-sync-device');
	const timestamp = request.headers.get('x-sync-timestamp');
	const signature = request.headers.get('x-sync-signature');

	if (!deviceId || !timestamp || !signature) return { response: fail('Missing sync signature.', 401) };
	const time = Date.parse(timestamp);
	if (!Number.isFinite(time) || Math.abs(Date.now() - time) > MAX_CLOCK_SKEW) {
		return { response: fail('Sync request timestamp is stale.', 401) };
	}

	const device = manifest.devices.find((candidate) => candidate.id === deviceId);
	if (!device || !statuses.includes(device.status)) {
		return { response: fail('This device is not allowed to sync.', 403) };
	}

	const bodyBytes = new Uint8Array(await request.clone().arrayBuffer());
	const bodyHash = await sha256Base64Url(bodyBytes);
	const material = encoder.encode(
		`${request.method}\n${path}\n${timestamp}\n${bodyHash}`
	);

	try {
		const key = await crypto.subtle.importKey(
			'jwk',
			device.signingPublicKey,
			{ name: 'ECDSA', namedCurve: 'P-256' },
			false,
			['verify']
		);
		const valid = await crypto.subtle.verify(
			{ name: 'ECDSA', hash: 'SHA-256' },
			key,
			fromBase64Url(signature),
			material
		);
		if (!valid) return { response: fail('Invalid sync signature.', 401) };
	} catch {
		return { response: fail('Invalid sync signature.', 401) };
	}

	return { device, body: bodyBytes };
}


/** WebSockets cannot set headers, so the live route signs its query string. */
async function verifyLiveRequest(context, manifest) {
	const request = context.request;
	const url = new URL(request.url);
	const params = new URLSearchParams(url.searchParams);
	const deviceId = params.get('device');
	const timestamp = params.get('timestamp');
	const signature = params.get('signature');
	params.delete('signature');
	if (!deviceId || !timestamp || !signature) return { response: fail('Missing live signature.', 401) };
	const time = Date.parse(timestamp);
	if (!Number.isFinite(time) || Math.abs(Date.now() - time) > MAX_CLOCK_SKEW) {
		return { response: fail('Live request timestamp is stale.', 401) };
	}
	const device = manifest.devices.find((candidate) => candidate.id === deviceId);
	if (!device || !['approved', 'pending'].includes(device.status)) {
		return { response: fail('This device is not allowed to sync.', 403) };
	}
	const canonicalPath = `${url.pathname}?${params.toString()}`;
	const bodyHash = await sha256Base64Url(new Uint8Array(0));
	const material = encoder.encode(`${request.method}\n${canonicalPath}\n${timestamp}\n${bodyHash}`);
	try {
		const key = await crypto.subtle.importKey(
			'jwk',
			device.signingPublicKey,
			{ name: 'ECDSA', namedCurve: 'P-256' },
			false,
			['verify']
		);
		const valid = await crypto.subtle.verify(
			{ name: 'ECDSA', hash: 'SHA-256' },
			key,
			fromBase64Url(signature),
			material
		);
		if (!valid) return { response: fail('Invalid live signature.', 401) };
	} catch {
		return { response: fail('Invalid live signature.', 401) };
	}
	return { device };
}

function parseJsonBody(body) {
	if (!body || body.length === 0) return null;
	try {
		return JSON.parse(new TextDecoder().decode(body));
	} catch {
		return null;
	}
}

function validGroupId(groupId) {
	return typeof groupId === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(groupId);
}

function validDevice(device) {
	return (
		device &&
		typeof device.id === 'string' &&
		typeof device.name === 'string' &&
		device.signingPublicKey &&
		device.wrappingPublicKey
	);
}

export async function onRequest(context) {
	const env = context.env;
	const url = new URL(context.request.url);
	const route = url.pathname.replace(/^\/sync\/?/, '').replace(/\/+$/, '');
	const groupId = url.searchParams.get('groupId') ?? '';

	try {
		if (route === 'create' && context.request.method === 'POST') {
			const body = await readJson(context.request);
			if (!body || !validGroupId(body.groupId) || !body.manifest) {
				return fail('Invalid create request.');
			}
			const manifest = body.manifest;
			if (
				manifest.groupId !== body.groupId ||
				!Array.isArray(manifest.devices) ||
				!manifest.devices.some((device) => device.status === 'approved' && validDevice(device))
			) {
				return fail('Invalid manifest.');
			}
			if (await getManifest(env, body.groupId)) return fail('Sync group already exists.', 409);
			manifest.version = 1;
			manifest.createdAt = new Date().toISOString();
			if (body.doc) {
				if (typeof body.doc.iv !== 'string' || typeof body.doc.ciphertext !== 'string') {
					return fail('Invalid initial document.');
				}
				manifest.doc = { version: 1, iv: body.doc.iv, ciphertext: body.doc.ciphertext };
			}
			await putManifest(env, manifest);
			const { doc: _doc, ...publicManifest } = manifest;
			return json({ ok: true, manifest: publicManifest });
		}

		if (route === 'join' && context.request.method === 'POST') {
			const body = await readJson(context.request);
			if (!body || !validGroupId(body.groupId) || !validDevice(body.device)) {
				return fail('Invalid join request.');
			}
			const manifest = await getManifest(env, body.groupId);
			if (!manifest) return fail('Sync group not found.', 404);
			if (!manifest.codeHash || !manifest.codeExpiresAt) {
				return fail('This sync group is not accepting new devices.', 403);
			}
			if (Date.now() > Date.parse(manifest.codeExpiresAt)) {
				return fail('The pairing code has expired.', 403);
			}
			const codeHash = await sha256Base64Url(encoder.encode(String(body.code ?? '')));
			if (codeHash !== manifest.codeHash) return fail('Invalid pairing code.', 403);

			const existing = manifest.devices.find((device) => device.id === body.device.id);
			if (existing?.status === 'approved') return fail('This device is already approved.');
			if (!existing) {
				manifest.devices.push({
					id: body.device.id,
					name: String(body.device.name).slice(0, 80),
					status: 'pending',
					signingPublicKey: body.device.signingPublicKey,
					wrappingPublicKey: body.device.wrappingPublicKey,
					addedAt: new Date().toISOString()
				});
				manifest.version += 1;
				await putManifest(env, manifest);
				await notifyRoom(env, groupId, {
					type: 'manifest',
					manifest: await manifestWithSeen(env, manifest)
				});
			}
			return json({ ok: true, status: 'pending' });
		}

		if (!validGroupId(groupId)) return fail('Missing or invalid group id.');

		const manifest = await getManifest(env, groupId);
		if (!manifest) return fail('Sync group not found.', 404);

		if (route === 'live' && context.request.method === 'GET') {
			const verified = await verifyLiveRequest(context, manifest);
			if (verified.response) return verified.response;
			const stub = roomStub(env, groupId);
			if (!stub) return fail('Realtime sync is not configured.', 503);
			await touchSeen(env, groupId, verified.device.id);
			return stub.fetch(context.request);
		}

		if (route === 'manifest' && context.request.method === 'GET') {
			const verified = await verifyRequest(context, manifest, ['approved', 'pending']);
			if (verified.response) return verified.response;
			await touchSeen(env, groupId, verified.device.id);
			return json({ manifest: await manifestWithSeen(env, manifest) });
		}

		if (route === 'approve' && context.request.method === 'POST') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const body = parseJsonBody(verified.body);
			if (!body || !body.deviceId || !body.wrappedKey) return fail('Invalid approve request.');
			if (body.version !== manifest.version) return fail('Manifest changed; refresh and retry.', 409);
			const device = manifest.devices.find((candidate) => candidate.id === body.deviceId);
			if (!device || device.status !== 'pending') return fail('Pending device not found.', 404);
			device.status = 'approved';
			device.approvedAt = new Date().toISOString();
			device.approvedBy = verified.device.id;
			device.wrappedKey = body.wrappedKey;
			manifest.version += 1;
			await putManifest(env, manifest);
			const publicManifest = await manifestWithSeen(env, manifest);
			await notifyRoom(env, groupId, {
				type: 'manifest',
				manifest: publicManifest,
				originDeviceId: verified.device.id
			});
			await touchSeen(env, groupId, verified.device.id);
			return json({ ok: true, manifest: publicManifest });
		}

		if (route === 'remove-device' && context.request.method === 'POST') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const body = parseJsonBody(verified.body);
			if (!body || !body.deviceId) return fail('Invalid remove request.');
			if (body.version !== manifest.version) return fail('Manifest changed; refresh and retry.', 409);
			if (body.deviceId === verified.device.id) return fail('Use Disable sync on this device.');
			const before = manifest.devices.length;
			manifest.devices = manifest.devices.filter((device) => device.id !== body.deviceId);
			if (manifest.devices.length === before) return fail('Device not found.', 404);
			manifest.version += 1;
			await putManifest(env, manifest);
			await notifyRoom(env, groupId, { type: 'revoke', deviceId: body.deviceId });
			const publicManifest = await manifestWithSeen(env, manifest);
			await notifyRoom(env, groupId, {
				type: 'manifest',
				manifest: publicManifest,
				originDeviceId: verified.device.id
			});
			await touchSeen(env, groupId, verified.device.id);
			return json({ ok: true, manifest: publicManifest });
		}

		if (route === 'rotate-code' && context.request.method === 'POST') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const body = parseJsonBody(verified.body);
			if (!body || typeof body.codeHash !== 'string' || typeof body.codeExpiresAt !== 'string') {
				return fail('Invalid rotate request.');
			}
			if (body.version !== manifest.version) return fail('Manifest changed; refresh and retry.', 409);
			manifest.codeHash = body.codeHash;
			manifest.codeExpiresAt = body.codeExpiresAt;
			manifest.version += 1;
			await putManifest(env, manifest);
			const publicManifest = await manifestWithSeen(env, manifest);
			await notifyRoom(env, groupId, {
				type: 'manifest',
				manifest: publicManifest,
				originDeviceId: verified.device.id
			});
			await touchSeen(env, groupId, verified.device.id);
			return json({ ok: true, manifest: publicManifest });
		}

		if (route === 'doc' && context.request.method === 'GET') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			await touchSeen(env, groupId, verified.device.id);
			return json({ doc: manifest.doc ?? null });
		}

		if (route === 'doc' && context.request.method === 'PUT') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const body = parseJsonBody(verified.body);
			if (
				!body ||
				typeof body.version !== 'number' ||
				typeof body.baseVersion !== 'number' ||
				typeof body.iv !== 'string' ||
				typeof body.ciphertext !== 'string'
			) {
				return fail('Invalid document upload.');
			}
			const currentVersion = Number(manifest.doc?.version) || 0;
			if (body.baseVersion !== currentVersion) {
				return json({ error: 'Document changed; merge and retry.', version: currentVersion }, 409);
			}
			const version = currentVersion + 1;
			manifest.doc = { version, iv: body.iv, ciphertext: body.ciphertext };
			await putManifest(env, manifest);
			await notifyRoom(env, groupId, {
				type: 'doc',
				doc: manifest.doc,
				originDeviceId: verified.device.id
			});
			await touchSeen(env, groupId, verified.device.id);
			return json({ ok: true, version });
		}

		if (route === 'images' && context.request.method === 'GET') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const raw = await env.SYNC_KV.get(imagesKey(groupId), { cacheTtl: 30 });
			let images = {};
			if (raw) {
				try {
					images = JSON.parse(raw);
				} catch {
					images = {};
				}
			}
			return json({ images });
		}

		if (route === 'image' && context.request.method === 'PUT') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const imageId = url.searchParams.get('imageId') ?? '';
			const hash = url.searchParams.get('hash') ?? '';
			if (!imageId || !hash || imageId.length > 100 || hash.length > 100) {
				return fail('Invalid image upload.');
			}
			await env.SYNC_KV.put(imageKey(groupId, imageId), verified.body.buffer, {
				metadata: { hash }
			});
			const raw = await env.SYNC_KV.get(imagesKey(groupId), { cacheTtl: 30 });
			let images = {};
			if (raw) {
				try {
					images = JSON.parse(raw);
				} catch {
					images = {};
				}
			}
			images[imageId] = hash;
			await env.SYNC_KV.put(imagesKey(groupId), JSON.stringify(images));
			await touchSeen(env, groupId, verified.device.id);
			return json({ ok: true });
		}

		if (route === 'image' && context.request.method === 'GET') {
			const verified = await verifyRequest(context, manifest, ['approved']);
			if (verified.response) return verified.response;
			const imageId = url.searchParams.get('imageId') ?? '';
			if (!imageId) return fail('Missing image id.');
			const bytes = await env.SYNC_KV.get(imageKey(groupId, imageId), {
				type: 'arrayBuffer',
				cacheTtl: 30
			});
			await touchSeen(env, groupId, verified.device.id);
			if (!bytes) return fail('Image not found.', 404);
			return new Response(bytes, {
				headers: { 'content-type': 'application/octet-stream' }
			});
		}

		return fail('Sync route not found.', 404);
	} catch (error) {
		console.error('sync error', error);
		return fail('Sync service error.', 500);
	}
}
