const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/** Short URL-safe id (works in browsers and Node). */
export function uid(length = 10): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	let id = '';
	for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
	return id;
}
