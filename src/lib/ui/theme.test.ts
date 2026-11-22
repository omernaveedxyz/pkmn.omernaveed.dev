import { describe, expect, it } from 'vitest';
import {
	nextThemeMode,
	readThemeMode,
	themeIsDark,
	themeModeLabel,
	themeStorageValue
} from './theme';

describe('theme mode', () => {
	it('defaults to auto when nothing or junk is stored', () => {
		expect(readThemeMode(null)).toBe('auto');
		expect(readThemeMode('')).toBe('auto');
		expect(readThemeMode('auto')).toBe('auto');
		expect(readThemeMode('sepia')).toBe('auto');
		expect(readThemeMode('light')).toBe('light');
		expect(readThemeMode('dark')).toBe('dark');
	});

	it('cycles auto → light → dark → auto', () => {
		expect(nextThemeMode('auto')).toBe('light');
		expect(nextThemeMode('light')).toBe('dark');
		expect(nextThemeMode('dark')).toBe('auto');
	});

	it('uses the system only in auto mode', () => {
		expect(themeIsDark('auto', true)).toBe(true);
		expect(themeIsDark('auto', false)).toBe(false);
		expect(themeIsDark('light', true)).toBe(false);
		expect(themeIsDark('dark', false)).toBe(true);
	});

	it('never stores the auto mode', () => {
		expect(themeStorageValue('auto')).toBeNull();
		expect(themeStorageValue('light')).toBe('light');
		expect(themeStorageValue('dark')).toBe('dark');
	});

	it('labels each mode', () => {
		expect(themeModeLabel('auto')).toBe('Auto (system)');
		expect(themeModeLabel('light')).toBe('Light');
		expect(themeModeLabel('dark')).toBe('Dark');
	});
});
