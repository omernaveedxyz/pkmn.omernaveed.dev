<script lang="ts">
	import type { Generation } from '#lib/types';
	import { oakCounts, oakGameSplit, oakPercent, shortGameLabel } from '#lib/data/oak';
	import { genAccent } from '#lib/ui/accents';
	import { btnSecondary, card } from '#lib/ui/classes';
	import PokeballProgress from './PokeballProgress.svelte';

	interface Props {
		generation: Generation;
	}

	let { generation }: Props = $props();

	let oak = $derived(generation.oak);
	let counts = $derived(oak ? oakCounts(oak) : null);
	let percent = $derived(counts ? oakPercent(counts) : 0);
	let accent = $derived(genAccent(generation.number));
	let split = $derived(oak ? oakGameSplit(oak) : []);

	function gameLabel(gameId?: string): string {
		if (!gameId) return 'Unassigned';
		const game = generation.games.find((candidate) => candidate.id === gameId);
		return game ? shortGameLabel(game.title) : 'Unknown';
	}
</script>

<div class="{card} flex flex-wrap items-center gap-4 p-4 sm:p-5">
	{#if oak && counts}
		<PokeballProgress {percent} size={56} {accent} />
		<div class="min-w-0 flex-1">
			<p class="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
				Professor Oak Challenge
			</p>
			<p class="text-sm font-semibold">
				{counts.caught} / {counts.total} caught
				{#if counts.evolve > 0}
					· <span class="text-amber-700 dark:text-amber-400">{counts.evolve} to evolve</span>
				{/if}
			</p>
			<p class="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
				{#each split as bucket (bucket.gameId ?? 'unassigned')}
					<span>{gameLabel(bucket.gameId)} {bucket.counts.caught}/{bucket.counts.total}</span>
				{/each}
			</p>
		</div>
		<a class={btnSecondary} href="/gen/{generation.id}/oak">Open tracker</a>
	{:else}
		<div
			class="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-lg dark:bg-slate-800"
		>
			🧪
		</div>
		<div class="min-w-0 flex-1">
			<p class="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
				Professor Oak Challenge
			</p>
			<p class="text-sm text-slate-600 dark:text-slate-400">
				Not started yet — track required Pokémon per story section.
			</p>
		</div>
		<a class={btnSecondary} href="/gen/{generation.id}/oak">Set up</a>
	{/if}
</div>
