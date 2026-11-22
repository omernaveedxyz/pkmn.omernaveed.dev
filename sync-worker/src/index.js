/**
 * Sync API and realtime fan-out for sync groups.
 *
 * Each group has one SQLite-backed Durable Object that owns its encrypted
 * manifest, latest document, images and device last-seen timestamps. WebSocket
 * clients receive encrypted updates immediately. No plaintext ever reaches this
 * Worker.
 *
 * KV is only read once per existing group to migrate data written by the old
 * Pages Function; new writes always go to SQLite.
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

function publicManifest(manifest) {
	const { doc: _doc, ...rest } = manifest;
	return rest;
}

/** Verifies the ECDSA signature headers. Returns { device, body } or { response }. */
async function verifyRequest(request, manifest, statuses) {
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
	const material = encoder.encode(`${request.method}\n${path}\n${timestamp}\n${bodyHash}`);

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
async function verifyLiveRequest(request, manifest) {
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

export class SyncRoom {
	constructor(state, env) {
		this.state = state;
		this.env = env;
		this.sql = state.storage.sql;
		this.schemaReady = false;
		this.seedPromise = null;
		try {
			// Keep application-level keepalives cheap without waking the object.
			this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
		} catch {
			/* older runtimes can still use protocol-level pings */
		}
	}

	ensureSchema() {
		if (this.schemaReady) return;
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
		);
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS manifest (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)'
		);
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS doc (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, iv TEXT NOT NULL, ciphertext TEXT NOT NULL)'
		);
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS images (image_id TEXT PRIMARY KEY, hash TEXT NOT NULL, bytes BLOB NOT NULL)'
		);
		this.sql.exec(
			'CREATE TABLE IF NOT EXISTS seen (device_id TEXT PRIMARY KEY, seen_at INTEGER NOT NULL)'
		);
		this.schemaReady = true;
	}

	// --------------------------------------------------------------- storage

	readManifest() {
		const rows = this.sql.exec('SELECT json FROM manifest WHERE id = 1').toArray();
		if (!rows.length) return null;
		try {
			return JSON.parse(rows[0].json);
		} catch {
			return null;
		}
	}

	writeManifest(manifest) {
		this.sql.exec(
			'INSERT OR REPLACE INTO manifest (id, json) VALUES (1, ?)',
			JSON.stringify(publicManifest(manifest))
		);
	}

	readDoc() {
		const rows = this.sql
			.exec('SELECT version, iv, ciphertext FROM doc WHERE id = 1')
			.toArray();
		return rows[0] ?? null;
	}

	writeDoc(doc) {
		this.sql.exec(
			'INSERT OR REPLACE INTO doc (id, version, iv, ciphertext) VALUES (1, ?, ?, ?)',
			Number(doc.version) || 1,
			String(doc.iv),
			String(doc.ciphertext)
		);
	}

	readMeta(key) {
		const rows = this.sql.exec('SELECT value FROM meta WHERE key = ?', key).toArray();
		return rows[0]?.value ?? null;
	}

	writeMeta(key, value) {
		this.sql.exec('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
	}

	manifestWithSeen(manifest) {
		const seen = new Map(
			this.sql
				.exec('SELECT device_id, seen_at FROM seen')
				.toArray()
				.map((row) => [row.device_id, Number(row.seen_at)])
		);
		const devices = manifest.devices.map((device) => {
			const lastSeen = seen.get(device.id);
			return lastSeen ? { ...device, lastSeenAt: new Date(lastSeen).toISOString() } : device;
		});
		return { ...publicManifest(manifest), devices };
	}

	touchSeen(deviceId) {
		const rows = this.sql
			.exec('SELECT seen_at FROM seen WHERE device_id = ?', deviceId)
			.toArray();
		const last = Number(rows[0]?.seen_at) || 0;
		if (Date.now() - last <= SEEN_THROTTLE) return;
		this.sql.exec(
			'INSERT OR REPLACE INTO seen (device_id, seen_at) VALUES (?, ?)',
			deviceId,
			Date.now()
		);
	}

	// ------------------------------------------------------------- migration

	async getManifest(groupId) {
		this.ensureSchema();
		if (!this.readMeta('seeded') && !this.readMeta('deleted') && this.env.SYNC_KV) {
			if (!this.seedPromise) {
				this.seedPromise = this.seedFromKv(groupId).finally(() => {
					this.seedPromise = null;
				});
			}
			await this.seedPromise;
		}
		return this.readManifest();
	}

	/**
	 * One-time copy of a group written by the old KV-backed API. Reads from KV
	 * only; successful copies are marked so KV is never read for this group again.
	 */
	async seedFromKv(groupId) {
		try {
			const raw = await this.env.SYNC_KV.get(`manifest:${groupId}`, { cacheTtl: 30 });
			if (!raw) return;
			const stored = JSON.parse(raw);
			if (!stored || !Array.isArray(stored.devices)) return;

			const doc = stored.doc;
			const manifest = publicManifest(stored);
			// A manifest broadcast from the old API may already be newer; keep it.
			if (!this.readManifest()) this.writeManifest(manifest);

			const existingDoc = this.readDoc();
			if (doc && (!existingDoc || Number(doc.version) > Number(existingDoc.version))) {
				this.writeDoc(doc);
			}

			const imagesRaw = await this.env.SYNC_KV.get(`images:${groupId}`, { cacheTtl: 30 });
			if (imagesRaw) {
				let index = {};
				try {
					index = JSON.parse(imagesRaw);
				} catch {
					index = {};
				}
				for (const [imageId, hash] of Object.entries(index)) {
					if (typeof hash !== 'string') continue;
					const bytes = await this.env.SYNC_KV.get(`image:${groupId}:${imageId}`, {
						type: 'arrayBuffer',
						cacheTtl: 30
					});
					if (!bytes) continue;
					this.sql.exec(
						'INSERT OR IGNORE INTO images (image_id, hash, bytes) VALUES (?, ?, ?)',
						imageId,
						hash,
						bytes
					);
				}
			}

			for (const device of manifest.devices) {
				const seen = await this.env.SYNC_KV.get(`seen:${groupId}:${device.id}`);
				if (!seen) continue;
				this.sql.exec(
					'INSERT OR IGNORE INTO seen (device_id, seen_at) VALUES (?, ?)',
					device.id,
					Number(seen)
				);
			}
			this.writeMeta('seeded', new Date().toISOString());
		} catch (error) {
			console.error('sync KV migration failed', error);
		}
	}

	// ---------------------------------------------------------------- routing

	async fetch(request) {
		this.ensureSchema();
		const url = new URL(request.url);

		if (url.pathname === '/broadcast' && request.method === 'POST') {
			return this.handleBroadcast(request);
		}

		if ((request.headers.get('Upgrade') ?? '').toLowerCase() === 'websocket') {
			return this.handleLive(request, url);
		}

		return this.handleApi(request, url);
	}

	handleBroadcast(request) {
		return request.text().then((payload) => {
			let message;
			try {
				message = JSON.parse(payload);
			} catch {
				return new Response('Invalid payload', { status: 400 });
			}

			if (message?.type === 'doc' && message.doc) {
				this.writeDoc(message.doc);
			}

			if (message?.type === 'manifest' && message.manifest?.devices) {
				// Keep the object's manifest fresh during the old KV-backed rollout.
				this.writeManifest(message.manifest);
			}

			if (message?.type === 'revoke' && typeof message.deviceId === 'string') {
				this.closeDevice(message.deviceId);
				return new Response('ok');
			}

			this.broadcastRaw(payload);
			return new Response('ok');
		});
	}

	async handleLive(request, url) {
		const groupId = url.searchParams.get('groupId') ?? '';
		if (!validGroupId(groupId)) return fail('Missing or invalid group id.');
		const manifest = await this.getManifest(groupId);
		if (!manifest) return fail('Sync group not found.', 404);
		const verified = await verifyLiveRequest(request, manifest);
		if (verified.response) return verified.response;

		const pair = new WebSocketPair();
		const [client, server] = Object.values(pair);
		const deviceId = verified.device.id;
		this.state.acceptWebSocket(server, [deviceId]);
		this.touchSeen(deviceId);

		const doc = this.readDoc();
		if (doc) server.send(JSON.stringify({ type: 'doc', doc }));
		return new Response(null, { status: 101, webSocket: client });
	}

	async handleApi(request, url) {
		const route = url.pathname.replace(/^\/sync\/?/, '').replace(/\/+$/, '');
		const groupId = url.searchParams.get('groupId') ?? '';

		try {
			if (route === 'create' && request.method === 'POST') {
				return await this.handleCreate(request);
			}
			if (route === 'join' && request.method === 'POST') {
				return await this.handleJoin(request);
			}

			if (!validGroupId(groupId)) return fail('Missing or invalid group id.');
			const manifest = await this.getManifest(groupId);
			if (!manifest) return fail('Sync group not found.', 404);

			if (route === 'manifest' && request.method === 'GET') {
				const verified = await verifyRequest(request, manifest, ['approved', 'pending']);
				if (verified.response) return verified.response;
				this.touchSeen(verified.device.id);
				return json({ manifest: this.manifestWithSeen(manifest) });
			}

			if (route === 'approve' && request.method === 'POST') {
				const verified = await verifyRequest(request, manifest, ['approved']);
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
				this.writeManifest(manifest);
				const updated = this.manifestWithSeen(manifest);
				this.broadcast({ type: 'manifest', manifest: updated, originDeviceId: verified.device.id });
				this.touchSeen(verified.device.id);
				return json({ ok: true, manifest: updated });
			}

			if (route === 'remove-device' && request.method === 'POST') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				const body = parseJsonBody(verified.body);
				if (!body || !body.deviceId) return fail('Invalid remove request.');
				if (body.version !== manifest.version) return fail('Manifest changed; refresh and retry.', 409);
				if (body.deviceId === verified.device.id) return fail('Use Disable sync on this device.');
				const before = manifest.devices.length;
				manifest.devices = manifest.devices.filter((device) => device.id !== body.deviceId);
				if (manifest.devices.length === before) return fail('Device not found.', 404);
				manifest.version += 1;
				this.writeManifest(manifest);
				this.sql.exec('DELETE FROM seen WHERE device_id = ?', body.deviceId);
				this.closeDevice(body.deviceId);
				const updated = this.manifestWithSeen(manifest);
				this.broadcast({ type: 'manifest', manifest: updated, originDeviceId: verified.device.id });
				this.touchSeen(verified.device.id);
				return json({ ok: true, manifest: updated });
			}

			if (route === 'rotate-code' && request.method === 'POST') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				const body = parseJsonBody(verified.body);
				if (!body || typeof body.codeHash !== 'string' || typeof body.codeExpiresAt !== 'string') {
					return fail('Invalid rotate request.');
				}
				if (body.version !== manifest.version) return fail('Manifest changed; refresh and retry.', 409);
				manifest.codeHash = body.codeHash;
				manifest.codeExpiresAt = body.codeExpiresAt;
				manifest.version += 1;
				this.writeManifest(manifest);
				const updated = this.manifestWithSeen(manifest);
				this.broadcast({ type: 'manifest', manifest: updated, originDeviceId: verified.device.id });
				this.touchSeen(verified.device.id);
				return json({ ok: true, manifest: updated });
			}

			if (route === 'doc' && request.method === 'GET') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				this.touchSeen(verified.device.id);
				return json({ doc: this.readDoc() });
			}

			if (route === 'doc' && request.method === 'PUT') {
				const verified = await verifyRequest(request, manifest, ['approved']);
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
				const current = this.readDoc();
				const currentVersion = Number(current?.version) || 0;
				if (body.baseVersion !== currentVersion) {
					return json({ error: 'Document changed; merge and retry.', version: currentVersion }, 409);
				}
				const version = currentVersion + 1;
				const doc = { version, iv: body.iv, ciphertext: body.ciphertext };
				this.writeDoc(doc);
				this.broadcast({ type: 'doc', doc, originDeviceId: verified.device.id });
				this.touchSeen(verified.device.id);
				return json({ ok: true, version });
			}

			if (route === 'images' && request.method === 'GET') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				const images = {};
				for (const row of this.sql.exec('SELECT image_id, hash FROM images').toArray()) {
					images[row.image_id] = row.hash;
				}
				return json({ images });
			}

			if (route === 'image' && request.method === 'PUT') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				const imageId = url.searchParams.get('imageId') ?? '';
				const hash = url.searchParams.get('hash') ?? '';
				if (!imageId || !hash || imageId.length > 100 || hash.length > 100) {
					return fail('Invalid image upload.');
				}
				this.sql.exec(
					'INSERT OR REPLACE INTO images (image_id, hash, bytes) VALUES (?, ?, ?)',
					imageId,
					hash,
					verified.body.buffer
				);
				this.touchSeen(verified.device.id);
				return json({ ok: true });
			}

			if (route === 'image' && request.method === 'GET') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				const imageId = url.searchParams.get('imageId') ?? '';
				if (!imageId) return fail('Missing image id.');
				const rows = this.sql
					.exec('SELECT bytes FROM images WHERE image_id = ?', imageId)
					.toArray();
				this.touchSeen(verified.device.id);
				if (!rows.length) return fail('Image not found.', 404);
				return new Response(rows[0].bytes, {
					headers: { 'content-type': 'application/octet-stream' }
				});
			}

			if (route === 'delete-group' && request.method === 'POST') {
				const verified = await verifyRequest(request, manifest, ['approved']);
				if (verified.response) return verified.response;
				this.sql.exec('DELETE FROM manifest');
				this.sql.exec('DELETE FROM doc');
				this.sql.exec('DELETE FROM images');
				this.sql.exec('DELETE FROM seen');
				this.writeMeta('deleted', new Date().toISOString());
				this.writeMeta('seeded', new Date().toISOString());
				this.closeAll('Sync group deleted');
				return json({ ok: true });
			}

			return fail('Sync route not found.', 404);
		} catch (error) {
			console.error('sync error', error);
			return fail('Sync service error.', 500);
		}
	}

	async handleCreate(request) {
		const body = await request.json().catch(() => null);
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
		if (
			body.doc &&
			(typeof body.doc.iv !== 'string' || typeof body.doc.ciphertext !== 'string')
		) {
			return fail('Invalid initial document.');
		}
		if (await this.getManifest(body.groupId)) return fail('Sync group already exists.', 409);
		this.sql.exec("DELETE FROM meta WHERE key IN ('deleted', 'seeded')");
		manifest.version = 1;
		manifest.createdAt = new Date().toISOString();
		this.writeManifest(manifest);
		this.writeMeta('seeded', new Date().toISOString());
		if (body.doc) {
			this.writeDoc({ version: 1, iv: body.doc.iv, ciphertext: body.doc.ciphertext });
		}
		return json({ ok: true, manifest: publicManifest(manifest) });
	}

	async handleJoin(request) {
		const body = await request.json().catch(() => null);
		if (!body || !validGroupId(body.groupId) || !validDevice(body.device)) {
			return fail('Invalid join request.');
		}
		const manifest = await this.getManifest(body.groupId);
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
			this.writeManifest(manifest);
			this.broadcast({ type: 'manifest', manifest: this.manifestWithSeen(manifest) });
		}
		return json({ ok: true, status: 'pending' });
	}

	// ------------------------------------------------------------ realtime

	broadcastRaw(payload) {
		for (const socket of this.state.getWebSockets()) {
			try {
				socket.send(payload);
			} catch {
				try {
					socket.close(1011, 'Sync broadcast failed');
				} catch {
					/* ignore */
				}
			}
		}
	}

	broadcast(message) {
		this.broadcastRaw(JSON.stringify(message));
	}

	closeDevice(deviceId) {
		for (const socket of this.state.getWebSockets(deviceId)) {
			try {
				socket.close(1008, 'Device removed from sync');
			} catch {
				/* ignore */
			}
		}
	}

	closeAll(reason) {
		for (const socket of this.state.getWebSockets()) {
			try {
				socket.close(1008, reason);
			} catch {
				/* ignore */
			}
		}
	}

	webSocketMessage(socket, message) {
		if (message === 'ping') {
			try {
				socket.send('pong');
			} catch {
				/* ignore */
			}
		}
	}

	webSocketClose() {
		/* sockets are tracked by the runtime */
	}

	webSocketError() {
		/* sockets are tracked by the runtime */
	}
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		if (!url.pathname.startsWith('/sync/')) {
			return new Response('pkmn sync worker', { status: 200 });
		}
		const route = url.pathname.replace(/^\/sync\/?/, '').replace(/\/+$/, '');
		let groupId = url.searchParams.get('groupId') ?? '';
		if (!groupId && (route === 'create' || route === 'join')) {
			try {
				const body = await request.clone().json();
				if (typeof body?.groupId === 'string') groupId = body.groupId;
			} catch {
				/* fall through to the validation error */
			}
		}
		if (!validGroupId(groupId)) {
			return json({ error: 'Missing or invalid group id.' }, 400);
		}
		if (!env.SYNC_ROOMS) return json({ error: 'Sync service is not configured.' }, 503);
		const stub = env.SYNC_ROOMS.get(env.SYNC_ROOMS.idFromName(groupId));
		return stub.fetch(request);
	}
};
