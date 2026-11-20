<script lang="ts">
	import { Eye } from '@lucide/svelte';
	import type { Generation } from '#lib/types';
	import { unownDexCounts, unownPercent } from '#lib/data/unown';
	import { genAccent } from '#lib/ui/accents';
	import { btnSecondary, card } from '#lib/ui/classes';
	import PokeballProgress from './PokeballProgress.svelte';

	interface Props {
		generation: Generation;
	}

	let { generation }: Props = $props();

	let unown = $derived(generation.unown);
	let counts = $derived(unown ? unownDexCounts(unown) : null);
	let percent = $derived(counts ? unownPercent(counts) : 0);
	let accent = $derived(genAccent(generation.number));
</script>

<div class="{card} flex flex-wrap items-center gap-4 p-4 sm:p-5">
	{#if unown && counts}
		<PokeballProgress {percent} size={56} {accent} />
		<div class="min-w-0 flex-1">
			<p class="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
				Unown Dex
			</p>
			<p class="text-sm font-semibold">
				{counts.caught} / {counts.total} caught
				{#if counts.total > counts.caught}
					· <span class="text-slate-500 dark:text-slate-400">{counts.total - counts.caught} to go</span>
				{/if}
			</p>
			<p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
				{unown.sections.length} independent stage{unown.sections.length === 1 ? '' : 's'}
			</p>
		</div>
		<a class={btnSecondary} href="/gen/{generation.id}/unown">Open dex</a>
	{:else}
		<div
			class="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
		>
			<Eye class="size-5" />
		</div>
		<div class="min-w-0 flex-1">
			<p class="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
				Unown Dex
			</p>
			<p class="text-sm text-slate-600 dark:text-slate-400">
				Optional — choose which of the 28 Unown forms to hunt at each of your own stages.
			</p>
		</div>
		<a class={btnSecondary} href="/gen/{generation.id}/unown">Set up</a>
	{/if}
</div>
