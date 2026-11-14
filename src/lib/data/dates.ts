/** Today as an ISO date string (local timezone). */
export function todayISO(): string {
	const now = new Date();
	const offset = now.getTimezoneOffset() * 60_000;
	return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/** Format minutes as "112H 20M" (minutes padded, hours unpadded). */
export function formatPlaytime(minutes: number | null | undefined): string | null {
	if (minutes == null || minutes <= 0) return null;
	const hours = Math.floor(minutes / 60);
	const mins = minutes % 60;
	return `${hours}H ${String(mins).padStart(2, '0')}M`;
}

/** Parse "112H 20M", "7:05", "90" (minutes) → minutes; null when unparseable. */
export function parsePlaytime(input: string): number | null {
	const value = input.trim();
	if (!value) return null;
	const hm = /^(\d+)\s*h(?:ours?)?\s*(\d+)?\s*m?(?:in(?:utes?)?)?$/i.exec(value);
	if (hm) return Number(hm[1]) * 60 + Number(hm[2] ?? 0);
	const colon = /^(\d+):(\d{1,2})$/.exec(value);
	if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
	const plain = /^(\d+)$/.exec(value);
	if (plain) return Number(plain[1]);
	return null;
}

export function formatDate(iso: string): string {
	const date = new Date(`${iso}T12:00:00`);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** Whole calendar days between two ISO dates (DST-safe); null when invalid. */
export function daysBetween(startISO: string, endISO: string): number | null {
	const start = toDayNumber(startISO);
	const end = toDayNumber(endISO);
	if (start === null || end === null) return null;
	return Math.max(0, end - start);
}

function toDayNumber(iso: string): number | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!match) return null;
	const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	return Number.isNaN(time) ? null : Math.floor(time / 86_400_000);
}

/** "Jul 25, 2026 – Nov 6, 2026" or "Since Jul 25, 2026" when ongoing. */
export function formatDateRange(startISO: string, endISO?: string): string {
	if (!endISO) return `Since ${formatDate(startISO)}`;
	return `${formatDate(startISO)} – ${formatDate(endISO)}`;
}
