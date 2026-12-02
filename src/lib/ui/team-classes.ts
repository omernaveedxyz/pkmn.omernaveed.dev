/**
 * Larger, consistent control styles for the team builder. Kept separate from
 * the shared tracker classes so the tracking pages keep their current density.
 */
const fieldBase =
	'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder-slate-400 shadow-sm transition outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-slate-500';

export const teamInput = `${fieldBase} h-11`;

export const teamTextarea = `${fieldBase} min-h-24 resize-y`;

export const teamLabel = 'block text-xs font-semibold text-slate-600 dark:text-slate-400';

const buttonBase =
	'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export const teamButtonPrimary = `${buttonBase} min-h-11 bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200`;

export const teamButtonSecondary = `${buttonBase} min-h-11 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`;

export const teamIconButton =
	'inline-flex size-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100';
