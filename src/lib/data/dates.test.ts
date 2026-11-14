import { describe, expect, it } from 'vitest';
import { daysBetween, formatDateRange, formatPlaytime, parsePlaytime, todayISO } from './dates';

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

describe('daysBetween', () => {
	it('counts whole calendar days without DST drift', () => {
		expect(daysBetween('2026-07-25', '2026-11-06')).toBe(104);
		expect(daysBetween('2026-01-01', '2026-02-01')).toBe(31);
		expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0);
		expect(daysBetween('2026-11-06', '2026-01-01')).toBe(0);
	});

	it('rejects invalid dates', () => {
		expect(daysBetween('nope', '2026-01-01')).toBeNull();
	});
});

describe('formatDateRange', () => {
	it('formats finished and ongoing ranges', () => {
		const finished = formatDateRange('2026-01-01', '2026-02-01');
		expect(finished).toContain('2026');
		expect(finished).toContain('–');

		const ongoing = formatDateRange('2026-01-01');
		expect(ongoing.startsWith('Since ')).toBe(true);
		expect(ongoing).toContain('2026');
	});
});
