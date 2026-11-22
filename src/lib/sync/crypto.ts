import type { SyncWrappedKey } from './types';

const encoder = new TextEncoder();

function bufferSource(bytes: Uint8Array): BufferSource {
	return bytes as unknown as BufferSource;
}

export function toBase64(bytes: Uint8Array | ArrayBuffer): string {
	const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let binary = '';
	for (let offset = 0; offset < view.length; offset += 0x8000) {
		binary += String.fromCharCode(...view.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

export function fromBase64(value: string): Uint8Array {
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
	return bytes;
}

export function toBase64Url(bytes: Uint8Array | ArrayBuffer): string {
	return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(value: string): Uint8Array {
	const padded = value.replace(/-/g, '+').replace(/_/g, '/');
	const suffix = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
	return fromBase64(padded + suffix);
}

export function randomId(bytes = 16): string {
	const data = crypto.getRandomValues(new Uint8Array(bytes));
	return toBase64Url(data);
}

export async function sha256Base64Url(value: string | Uint8Array): Promise<string> {
	const data = typeof value === 'string' ? encoder.encode(value) : value;
	const digest = await crypto.subtle.digest('SHA-256', bufferSource(data));
	return toBase64Url(digest);
}

export function randomGroupKey(): string {
	return toBase64(crypto.getRandomValues(new Uint8Array(32)));
}

async function importAesKey(rawBase64: string): Promise<CryptoKey> {
	return crypto.subtle.importKey('raw', bufferSource(fromBase64(rawBase64)), 'AES-GCM', false, [
		'encrypt',
		'decrypt'
	]);
}

export async function encryptText(
	groupKey: string,
	text: string
): Promise<{ iv: string; ciphertext: string }> {
	const key = await importAesKey(groupKey);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const ciphertext = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv: bufferSource(iv) },
		key,
		bufferSource(encoder.encode(text))
	);
	return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}

export async function decryptText(
	groupKey: string,
	payload: { iv: string; ciphertext: string }
): Promise<string> {
	const key = await importAesKey(groupKey);
	const plaintext = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bufferSource(fromBase64(payload.iv)) },
		key,
		bufferSource(fromBase64(payload.ciphertext))
	);
	return new TextDecoder().decode(plaintext);
}

export async function encryptBinary(groupKey: string, bytes: Uint8Array): Promise<Uint8Array> {
	const key = await importAesKey(groupKey);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const ciphertext = new Uint8Array(
		await crypto.subtle.encrypt(
			{ name: 'AES-GCM', iv: bufferSource(iv) },
			key,
			bufferSource(bytes)
		)
	);
	const output = new Uint8Array(iv.length + ciphertext.length);
	output.set(iv, 0);
	output.set(ciphertext, iv.length);
	return output;
}

export async function decryptBinary(groupKey: string, payload: Uint8Array): Promise<Uint8Array> {
	const key = await importAesKey(groupKey);
	const iv = payload.subarray(0, 12);
	const ciphertext = payload.subarray(12);
	const plaintext = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bufferSource(iv) },
		key,
		bufferSource(ciphertext)
	);
	return new Uint8Array(plaintext);
}

export async function generateSigningKeys() {
	const pair = await crypto.subtle.generateKey(
		{ name: 'ECDSA', namedCurve: 'P-256' },
		true,
		['sign', 'verify']
	);
	const privateKey = await crypto.subtle.exportKey('jwk', pair.privateKey);
	const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
	return { privateKey, publicKey };
}

export async function generateWrappingKeys() {
	const pair = await crypto.subtle.generateKey(
		{ name: 'ECDH', namedCurve: 'P-256' },
		true,
		['deriveKey', 'deriveBits']
	);
	const privateKey = await crypto.subtle.exportKey('jwk', pair.privateKey);
	const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
	return { privateKey, publicKey };
}

export async function signRequest(
	privateJwk: JsonWebKey,
	method: string,
	path: string,
	timestamp: string,
	body: string | Uint8Array
): Promise<string> {
	const key = await crypto.subtle.importKey(
		'jwk',
		privateJwk,
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);
	const bytes = typeof body === 'string' ? encoder.encode(body) : body;
	const bodyHash = await sha256Base64Url(bytes);
	const signature = await crypto.subtle.sign(
		{ name: 'ECDSA', hash: 'SHA-256' },
		key,
		bufferSource(encoder.encode(`${method}\n${path}\n${timestamp}\n${bodyHash}`))
	);
	return toBase64Url(signature);
}

async function deriveWrappingKey(
	privateJwk: JsonWebKey,
	publicJwk: JsonWebKey
): Promise<CryptoKey> {
	const privateKey = await crypto.subtle.importKey(
		'jwk',
		privateJwk,
		{ name: 'ECDH', namedCurve: 'P-256' },
		false,
		['deriveKey']
	);
	const publicKey = await crypto.subtle.importKey(
		'jwk',
		publicJwk,
		{ name: 'ECDH', namedCurve: 'P-256' },
		false,
		[]
	);
	return crypto.subtle.deriveKey(
		{ name: 'ECDH', public: publicKey },
		privateKey,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

export async function wrapGroupKey(
	groupKey: string,
	ownPrivateJwk: JsonWebKey,
	otherPublicJwk: JsonWebKey,
	wrappedByDeviceId: string
): Promise<SyncWrappedKey> {
	const key = await deriveWrappingKey(ownPrivateJwk, otherPublicJwk);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const ciphertext = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv: bufferSource(iv) },
		key,
		bufferSource(fromBase64(groupKey))
	);
	return { iv: toBase64(iv), ciphertext: toBase64(ciphertext), wrappedByDeviceId };
}

export async function unwrapGroupKey(
	wrapped: SyncWrappedKey,
	ownPrivateJwk: JsonWebKey,
	otherPublicJwk: JsonWebKey
): Promise<string> {
	const key = await deriveWrappingKey(ownPrivateJwk, otherPublicJwk);
	const plaintext = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bufferSource(fromBase64(wrapped.iv)) },
		key,
		bufferSource(fromBase64(wrapped.ciphertext))
	);
	return toBase64(plaintext);
}

export function generatePairingCode(): string {
	return randomId(12);
}
