export type ThemeMode = 'auto' | 'light' | 'dark';

export const THEME_KEY = 'pkmn-theme';

/** Missing or unknown stored values mean "follow the system". */
export function readThemeMode(stored: string | null): ThemeMode {
	return stored === 'light' || stored === 'dark' ? stored : 'auto';
}

/** Auto → Light → Dark → Auto. */
export function nextThemeMode(mode: ThemeMode): ThemeMode {
	if (mode === 'auto') return 'light';
	if (mode === 'light') return 'dark';
	return 'auto';
}

export function themeIsDark(mode: ThemeMode, systemDark: boolean): boolean {
	return mode === 'auto' ? systemDark : mode === 'dark';
}

/** Auto is never written; its absence is what keeps following the system. */
export function themeStorageValue(mode: ThemeMode): string | null {
	return mode === 'auto' ? null : mode;
}

export function themeModeLabel(mode: ThemeMode): string {
	return mode === 'auto' ? 'Auto (system)' : mode === 'light' ? 'Light' : 'Dark';
}
