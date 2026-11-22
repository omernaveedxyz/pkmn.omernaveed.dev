import { describe, expect, it } from 'vitest';
import {
	decryptBinary,
	decryptText,
	encryptBinary,
	encryptText,
	generateSigningKeys,
	generateWrappingKeys,
	randomGroupKey,
	sha256Base64Url,
	signRequest,
	unwrapGroupKey,
	wrapGroupKey
} from './crypto';

describe('sync crypto', () => {
	it('encrypts and decrypts text', async () => {
		const key = randomGroupKey();
		const encrypted = await encryptText(key, 'sensitive tracker data');
		expect(encrypted.ciphertext).not.toContain('sensitive');
		expect(await decryptText(key, encrypted)).toBe('sensitive tracker data');
	});

	it('encrypts and decrypts binary data', async () => {
		const key = randomGroupKey();
		const bytes = crypto.getRandomValues(new Uint8Array(1024));
		const encrypted = await encryptBinary(key, bytes);
		expect(encrypted).not.toEqual(bytes);
		expect(await decryptBinary(key, encrypted)).toEqual(bytes);
	});

	it('wraps the group key for another device', async () => {
		const groupKey = randomGroupKey();
		const a = await generateWrappingKeys();
		const b = await generateWrappingKeys();
		const wrapped = await wrapGroupKey(groupKey, a.privateKey, b.publicKey, 'device-a');
		expect(wrapped.wrappedByDeviceId).toBe('device-a');
		expect(await unwrapGroupKey(wrapped, b.privateKey, a.publicKey)).toBe(groupKey);
	});

	it('signs requests and hashes bodies deterministically', async () => {
		const signing = await generateSigningKeys();
		const timestamp = '2026-01-01T00:00:00.000Z';
		const first = await signRequest(signing.privateKey, 'GET', '/sync/doc', timestamp, '');
		const second = await signRequest(signing.privateKey, 'GET', '/sync/doc', timestamp, '');
		expect(first.length).toBeGreaterThan(40);
		expect(second.length).toBeGreaterThan(40);

		const bodyHash = await sha256Base64Url('');
		const material = new TextEncoder().encode(`GET\n/sync/doc\n${timestamp}\n${bodyHash}`);
		const publicKey = await crypto.subtle.importKey(
			'jwk',
			signing.publicKey,
			{ name: 'ECDSA', namedCurve: 'P-256' },
			false,
			['verify']
		);
		const signatureBytes = Uint8Array.from(atob(first.replace(/-/g, '+').replace(/_/g, '/')), (char) =>
			char.charCodeAt(0)
		);
		expect(
			await crypto.subtle.verify(
				{ name: 'ECDSA', hash: 'SHA-256' },
				publicKey,
				signatureBytes,
				material
			)
		).toBe(true);
		expect(await sha256Base64Url('hello')).toBe(await sha256Base64Url('hello'));
		expect(await sha256Base64Url('hello')).not.toBe(await sha256Base64Url('world'));
	});
});
