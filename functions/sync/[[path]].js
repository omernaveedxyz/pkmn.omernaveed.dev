/**
 * Sync API proxy.
 *
 * All sync state (manifest, encrypted document, images, last-seen times) lives
 * in the group's SQLite-backed Durable Object. This function only resolves the
 * group id and forwards the original request so signature paths stay intact.
 *
 * `SYNC_ORIGIN` is a local-development fallback: `wrangler pages dev` cannot
 * bind a Durable Object from a separately deployed Worker.
 */

const GROUP_ID = /^[A-Za-z0-9_-]{16,64}$/;

function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

function roomStub(env, groupId) {
	if (!env.SYNC_ROOMS) return null;
	try {
		return env.SYNC_ROOMS.get(env.SYNC_ROOMS.idFromName(groupId));
	} catch {
		return null;
	}
}

export async function onRequest(context) {
	const url = new URL(context.request.url);
	const route = url.pathname.replace(/^\/sync\/?/, '').replace(/\/+$/, '');
	let groupId = url.searchParams.get('groupId') ?? '';

	// Create/join carry the group id in the JSON body, not the query string.
	if (!groupId && (route === 'create' || route === 'join')) {
		try {
			const body = await context.request.clone().json();
			if (typeof body?.groupId === 'string') groupId = body.groupId;
		} catch {
			/* fall through to the validation error */
		}
	}

	if (!GROUP_ID.test(groupId)) return json({ error: 'Missing or invalid group id.' }, 400);

	const stub = roomStub(context.env, groupId);
	try {
		if (stub) return await stub.fetch(context.request);
		if (context.env.SYNC_ORIGIN) {
			const target = new URL(`${url.pathname}${url.search}`, context.env.SYNC_ORIGIN);
			return await fetch(target, context.request);
		}
	} catch (error) {
		console.error('sync request failed', error);
		return json({ error: 'Sync service error.' }, 500);
	}

	return json({ error: 'Sync service is not configured.' }, 503);
}
