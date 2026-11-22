/**
 * Realtime fan-out for sync groups.
 *
 * Each group has one SQLite-backed Durable Object holding its live WebSocket
 * connections and the latest encrypted document. The Pages Function writes
 * to KV and then pushes the same encrypted payload here for instant delivery.
 * No plaintext ever reaches this Worker.
 */
export class SyncRoom {
	constructor(state) {
		this.state = state;
		this.sockets = new Map();
	}

	async fetch(request) {
		const url = new URL(request.url);

		if (url.pathname === '/broadcast' && request.method === 'POST') {
			const payload = await request.text();
			let message;
			try {
				message = JSON.parse(payload);
			} catch {
				return new Response('Invalid payload', { status: 400 });
			}

			if (message?.type === 'doc' && message.doc) {
				await this.state.storage.put('doc', message.doc);
			}

			if (message?.type === 'revoke' && typeof message.deviceId === 'string') {
				for (const [socket, deviceId] of this.sockets) {
					if (deviceId !== message.deviceId) continue;
					try {
						socket.close(1008, 'Device removed from sync');
					} catch {
						/* ignore */
					}
					this.sockets.delete(socket);
				}
				return new Response('ok');
			}

			for (const socket of this.sockets.keys()) {
				try {
					socket.send(payload);
				} catch {
					this.sockets.delete(socket);
				}
			}
			return new Response('ok');
		}

		if ((request.headers.get('Upgrade') ?? '').toLowerCase() === 'websocket') {
			const pair = new WebSocketPair();
			const [client, server] = Object.values(pair);
			const deviceId = url.searchParams.get('device') ?? '';
			server.accept();
			this.sockets.set(server, deviceId);
			server.addEventListener('close', () => this.sockets.delete(server));
			server.addEventListener('error', () => this.sockets.delete(server));

			const doc = await this.state.storage.get('doc');
			if (doc) server.send(JSON.stringify({ type: 'doc', doc }));
			return new Response(null, { status: 101, webSocket: client });
		}

		return new Response('Not found', { status: 404 });
	}
}

export default {
	fetch() {
		return new Response('pkmn sync worker', { status: 200 });
	}
};
