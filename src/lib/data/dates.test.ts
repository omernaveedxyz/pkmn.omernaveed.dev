import { describe, expect, it } from 'vitest';
import { formatPlaytime, parsePlaytime, todayISO } from './dates';

describe('formatPlaytime', () => {
	it('formats minutes as H H MM M', () => {
		expect(formatPlaytime(6740)).toBe('112H 20M');
		expect(formatPlaytime(60)).toBe('1H 00M');
		expect(formatPlaytime(581)).toBe('9H 41M');
	});

	it('returns null for missing or zero values', () => {
		expect(formatPlaytime(null)).toBeNull();
		expect(formatPlaytime(undefined)).toBeNull();
		expect(formatPlaytime(0)).toBeNull();
	});
});

describe('parsePlaytime', () => {
	it('parses the documented formats', () => {
		expect(parsePlaytime('112H 20M')).toBe(6740);
		expect(parsePlaytime('7h')).toBe(420);
		expect(parsePlaytime('7:05')).toBe(425);
		expect(parsePlaytime('90')).toBe(90);
		expect(parsePlaytime('  12H 30M ')).toBe(750);
	});

	it('rejects nonsense', () => {
		expect(parsePlaytime('')).toBeNull();
		expect(parsePlaytime('later maybe')).toBeNull();
	});
});

describe('todayISO', () => {
	it('returns a YYYY-MM-DD string', () => {
		expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});
});
