/** Shared, static Tailwind classes for Pokémon types (chips and chart cells). */
const CHIP: Record<string, string> = {
	normal: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
	fire: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
	water: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
	electric: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-300',
	grass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
	ice: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300',
	fighting: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
	poison: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
	ground: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
	flying: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300',
	psychic: 'bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300',
	bug: 'bg-lime-100 text-lime-800 dark:bg-lime-500/15 dark:text-lime-300',
	rock: 'bg-stone-100 text-stone-700 dark:bg-stone-500/15 dark:text-stone-300',
	ghost: 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300',
	dragon: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
	dark: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200',
	steel: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-500/15 dark:text-zinc-300',
	fairy: 'bg-pink-100 text-pink-700 dark:bg-pink-400/15 dark:text-pink-200'
};

const CELL: Record<string, string> = {
	normal: 'bg-slate-400 text-white',
	fire: 'bg-orange-500 text-white',
	water: 'bg-sky-500 text-white',
	electric: 'bg-yellow-400 text-slate-900',
	grass: 'bg-emerald-500 text-white',
	ice: 'bg-cyan-400 text-slate-900',
	fighting: 'bg-rose-600 text-white',
	poison: 'bg-fuchsia-600 text-white',
	ground: 'bg-amber-500 text-slate-900',
	flying: 'bg-indigo-400 text-white',
	psychic: 'bg-pink-500 text-white',
	bug: 'bg-lime-500 text-slate-900',
	rock: 'bg-stone-500 text-white',
	ghost: 'bg-violet-600 text-white',
	dragon: 'bg-blue-600 text-white',
	dark: 'bg-slate-700 text-white',
	steel: 'bg-zinc-500 text-white',
	fairy: 'bg-pink-400 text-slate-900'
};

function key(type: string): string {
	return type.toLowerCase();
}

export function typeChipClass(type: string): string {
	return CHIP[key(type)] ?? CHIP.normal;
}

export function typeCellClass(type: string): string {
	return CELL[key(type)] ?? CELL.normal;
}
