import { describe, expect, it } from 'vitest';
import type { UnownDex, UnownSection } from '../types';
import {
	isUnownFormId,
	isUnownSectionComplete,
	sortUnownEntries,
	UNOWN_FORMS,
	unownDexCounts,
	unownForm,
	unownPercent,
	unownSectionCounts,
	unownTrackedForms
} from './unown';

function section(entries: Array<{ form: string; caught: boolean }>): UnownSection {
	return {
		id: 'section',
		name: 'Pre-Badge 1',
		entries: entries.map((entry, index) => ({ id: `entry-${index}`, ...entry }))
	};
}

describe('unown forms', () => {
	it('lists all 28 forms in A–Z, !, ? order', () => {
		expect(UNOWN_FORMS).toHaveLength(28);
		expect(UNOWN_FORMS.slice(0, 3).map((form) => form.letter)).toEqual(['A', 'B', 'C']);
		expect(UNOWN_FORMS.slice(-2).map((form) => form.letter)).toEqual(['!', '?']);
		expect(UNOWN_FORMS.map((form) => form.id).slice(0, 26)).toEqual(
			'abcdefghijklmnopqrstuvwxyz'.split('')
		);
	});

	it('maps form ids to names and sprites', () => {
		expect(unownForm('a')?.name).toBe('Unown A');
		expect(unownForm('a')?.sprite).toContain('/201.png');
		expect(unownForm('b')?.sprite).toContain('/201-b.png');
		expect(unownForm('exclamation')?.sprite).toContain('/201-exclamation.png');
		expect(unownForm('question')?.sprite).toContain('/201-question.png');
		expect(unownForm('missing')).toBeUndefined();
		expect(isUnownFormId('z')).toBe(true);
		expect(isUnownFormId('exclamation')).toBe(true);
		expect(isUnownFormId('201')).toBe(false);
	});

	it('sorts entries into canonical form order', () => {
		expect(
			sortUnownEntries([
				{ form: 'question' },
				{ form: 'c' },
				{ form: 'a' },
				{ form: 'exclamation' }
			]).map((entry) => entry.form)
		).toEqual(['a', 'c', 'exclamation', 'question']);
	});
});

describe('unown counts', () => {
	it('counts caught forms per section and across the dex', () => {
		const first = section([
			{ form: 'a', caught: true },
			{ form: 'b', caught: false }
		]);
		const second = section([{ form: 'c', caught: true }]);
		const dex: UnownDex = { sections: [first, second] };

		expect(unownSectionCounts(first)).toEqual({ total: 2, caught: 1 });
		expect(unownDexCounts(dex)).toEqual({ total: 3, caught: 2 });
		expect(unownPercent(unownDexCounts(dex))).toBe(66.7);
		expect(unownPercent({ total: 0, caught: 0 })).toBe(0);
	});

	it('requires at least one form and every form caught to complete a stage', () => {
		expect(isUnownSectionComplete(section([]))).toBe(false);
		expect(
			isUnownSectionComplete(
				section([
					{ form: 'a', caught: true },
					{ form: 'b', caught: false }
				])
			)
		).toBe(false);
		expect(
			isUnownSectionComplete(
				section([
					{ form: 'a', caught: true },
					{ form: 'b', caught: true }
				])
			)
		).toBe(true);
	});

	it('collects forms already assigned anywhere in the dex', () => {
		const dex: UnownDex = {
			sections: [section([{ form: 'a', caught: true }]), section([{ form: 'b', caught: false }])]
		};
		expect(unownTrackedForms(dex)).toEqual(new Set(['a', 'b']));
	});
});
