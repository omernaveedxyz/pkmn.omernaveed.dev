<script lang="ts">
	import { page } from '$app/state';
	import UnownDexPanel from '#lib/components/UnownDexPanel.svelte';
	import { tracker } from '#lib/data/store.svelte';
	import { genAccent } from '#lib/ui/accents';

	let genId = $derived(page.params.gen ?? '');
	let generation = $derived(tracker.getGeneration(genId));
	let accent = $derived(genAccent(generation?.number ?? 1));
</script>

<svelte:head>
	<title>Unown Dex — {generation?.name ?? 'Generation'} — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
{:else if !generation}
	<div class="mx-auto max-w-md py-16 text-center">
		<h1 class="text-xl font-bold">Generation not found</h1>
		<p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
			It may have been deleted, or this browser has no data. Progress is local to each browser.
		</p>
		<a class="mt-4 inline-block text-sm font-semibold underline" href="/">Back to dashboard</a>
	</div>
{:else}
	<div class="space-y-6">
		<div
			class="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400"
		>
			<a href="/" class="hover:text-slate-800 dark:hover:text-slate-200">Dashboard</a>
			<span>/</span>
			<a href="/gen/{generation.id}" class="hover:text-slate-800 dark:hover:text-slate-200"
				>{generation.name}</a
			>
			<span>/</span>
			<span class="text-slate-800 dark:text-slate-200">Unown Dex</span>
		</div>

		<UnownDexPanel genId={generation.id} dex={generation.unown} {accent} />
	</div>
{/if}
