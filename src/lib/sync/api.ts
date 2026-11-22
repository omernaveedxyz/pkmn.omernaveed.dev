import { signRequest } from './crypto';
import type { SyncConfig, SyncDevice, SyncManifest, SyncWrappedKey } from './types';

const BASE = '/sync';
const encoder = new TextEncoder();

export class SyncApiError extends Error {
	status: number;
	data: unknown;

	constructor(message: string, status: number, data?: unknown) {
		super(message);
		this.name = 'SyncApiError';
		this.status = status;
		this.data = data;
	}
}

async function readResponse(response: Response): Promise<unknown> {
	const text = await response.text();
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

function errorMessage(data: unknown, fallback: string): string {
	return data && typeof data === 'object' && 'error' in data
		? String((data as { error: unknown }).error)
		: fallback;
}

async function unsignedJson(path: string, payload: unknown): Promise<unknown> {
	const response = await fetch(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	});
	const data = await readResponse(response);
	if (!response.ok) {
		throw new SyncApiError(errorMessage(data, 'Sync request failed.'), response.status, data);
	}
	return data;
}

interface SignedBody {
	json?: unknown;
	bytes?: Uint8Array;
	contentType?: string;
}

async function signedRequest(
	config: SyncConfig,
	method: 'GET' | 'POST' | 'PUT',
	path: string,
	body?: SignedBody
): Promise<Response> {
	const bytes = body?.bytes
		? body.bytes
		: body?.json !== undefined
			? encoder.encode(JSON.stringify(body.json))
			: new Uint8Array();
	const timestamp = new Date().toISOString();
	const signature = await signRequest(
		config.signingPrivateKey,
		method,
		path,
		timestamp,
		bytes
	);
	const headers: Record<string, string> = {
		'x-sync-device': config.deviceId,
		'x-sync-timestamp': timestamp,
		'x-sync-signature': signature
	};
	if (body?.bytes) headers['content-type'] = body.contentType ?? 'application/octet-stream';
	else if (body?.json !== undefined) headers['content-type'] = 'application/json';

	const response = await fetch(path, {
		method,
		headers,
		body: bytes.length > 0 ? (bytes as unknown as BodyInit) : undefined
	});
	if (!response.ok) {
		const data = await readResponse(response);
		throw new SyncApiError(errorMessage(data, 'Sync request failed.'), response.status, data);
	}
	return response;
}

export function syncPath(route: string, params: Record<string, string> = {}): string {
	const query = new URLSearchParams(params).toString();
	return `${BASE}/${route}${query ? `?${query}` : ''}`;
}

export async function createGroup(
	groupId: string,
	manifest: SyncManifest,
	doc?: { version: number; iv: string; ciphertext: string }
): Promise<SyncManifest> {
	const data = (await unsignedJson(syncPath('create'), { groupId, manifest, doc })) as {
		manifest: SyncManifest;
	};
	return data.manifest;
}

export async function joinGroup(
	groupId: string,
	code: string,
	device: Pick<
		SyncDevice,
		'id' | 'name' | 'signingPublicKey' | 'wrappingPublicKey'
	>
): Promise<void> {
	await unsignedJson(syncPath('join'), { groupId, code, device });
}

export async function liveSocketUrl(config: SyncConfig): Promise<string> {
	const timestamp = new Date().toISOString();
	const params = new URLSearchParams({
		device: config.deviceId,
		groupId: config.groupId,
		timestamp
	});
	const path = `${BASE}/live?${params.toString()}`;
	const signature = await signRequest(
		config.signingPrivateKey,
		'GET',
		path,
		timestamp,
		''
	);
	const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
	return `${protocol}//${location.host}${path}&signature=${encodeURIComponent(signature)}`;
}

export async function fetchManifest(config: SyncConfig): Promise<SyncManifest> {
	const response = await signedRequest(
		config,
		'GET',
		syncPath('manifest', { groupId: config.groupId })
	);
	const data = (await response.json()) as { manifest: SyncManifest };
	return data.manifest;
}

export async function approveDevice(
	config: SyncConfig,
	deviceId: string,
	wrappedKey: SyncWrappedKey,
	version: number
): Promise<SyncManifest> {
	const response = await signedRequest(
		config,
		'POST',
		syncPath('approve', { groupId: config.groupId }),
		{ json: { deviceId, wrappedKey, version } }
	);
	const data = (await response.json()) as { manifest: SyncManifest };
	return data.manifest;
}

export async function removeDevice(
	config: SyncConfig,
	deviceId: string,
	version: number
): Promise<SyncManifest> {
	const response = await signedRequest(
		config,
		'POST',
		syncPath('remove-device', { groupId: config.groupId }),
		{ json: { deviceId, version } }
	);
	const data = (await response.json()) as { manifest: SyncManifest };
	return data.manifest;
}

export async function rotateCode(
	config: SyncConfig,
	codeHash: string,
	codeExpiresAt: string,
	version: number
): Promise<SyncManifest> {
	const response = await signedRequest(
		config,
		'POST',
		syncPath('rotate-code', { groupId: config.groupId }),
		{ json: { codeHash, codeExpiresAt, version } }
	);
	const data = (await response.json()) as { manifest: SyncManifest };
	return data.manifest;
}

export interface RemoteDoc {
	version: number;
	iv: string;
	ciphertext: string;
}

export async function fetchDoc(config: SyncConfig): Promise<RemoteDoc | null> {
	const response = await signedRequest(config, 'GET', syncPath('doc', { groupId: config.groupId }));
	const data = (await response.json()) as { doc: RemoteDoc | null };
	return data.doc;
}

export async function pushDoc(
	config: SyncConfig,
	payload: { baseVersion: number; version: number; iv: string; ciphertext: string }
): Promise<number> {
	const response = await signedRequest(config, 'PUT', syncPath('doc', { groupId: config.groupId }), {
		json: payload
	});
	const data = (await response.json()) as { version: number };
	return data.version;
}

export async function fetchImages(config: SyncConfig): Promise<Record<string, string>> {
	const response = await signedRequest(
		config,
		'GET',
		syncPath('images', { groupId: config.groupId })
	);
	const data = (await response.json()) as { images: Record<string, string> };
	return data.images ?? {};
}

export async function pushImage(
	config: SyncConfig,
	imageId: string,
	hash: string,
	bytes: Uint8Array
): Promise<void> {
	await signedRequest(
		config,
		'PUT',
		syncPath('image', { groupId: config.groupId, imageId, hash }),
		{ bytes }
	);
}

export async function fetchImage(config: SyncConfig, imageId: string): Promise<Uint8Array> {
	const response = await signedRequest(
		config,
		'GET',
		syncPath('image', { groupId: config.groupId, imageId })
	);
	return new Uint8Array(await response.arrayBuffer());
}
