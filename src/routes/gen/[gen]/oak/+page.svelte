<script lang="ts">
	import { FlaskConical, Eye, EyeOff, Plus } from '@lucide/svelte';
	import { page } from '$app/state';
	import OakSectionCard from '#lib/components/OakSectionCard.svelte';
	import OakSectionForm from '#lib/components/OakSectionForm.svelte';
	import PokeballProgress from '#lib/components/PokeballProgress.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import UnownDexPanel from '#lib/components/UnownDexPanel.svelte';
	import {
		oakCounts,
		oakGameSplit,
		oakPercent,
		oakProgressColor,
		oakTemplateSections,
		shortGameLabel
	} from '#lib/data/oak';
	import { tracker } from '#lib/data/store.svelte';
	import { unownDexCounts } from '#lib/data/unown';
	import { genAccent } from '#lib/ui/accents';
	import { btnDanger, btnPrimary, btnSecondary, card } from '#lib/ui/classes';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';

	let genId = $derived(page.params.gen ?? '');
	let generation = $derived(tracker.getGeneration(genId));
	let oak = $derived(generation?.oak);
	let games = $derived(generation ? tracker.gamesSorted(generation) : []);
	let accent = $derived(genAccent(generation?.number ?? 1));
	let counts = $derived(oak ? oakCounts(oak) : null);
	let percent = $derived(counts ? oakPercent(counts) : 0);
	let split = $derived(oak ? oakGameSplit(oak) : []);
	let unownCounts = $derived(generation?.unown ? unownDexCounts(generation.unown) : null);
	let unownEnabled = $derived(Boolean(generation?.unown));
	let tab = $derived(page.url.searchParams.get('tab') === 'unown' ? 'unown' : 'oak');

	let addingSection = $state(false);

	function gameLabel(gameId?: string): string {
		if (!gameId) return 'Any game';
		const game = games.find((candidate) => candidate.id === gameId);
		return game ? shortGameLabel(game.title) : 'Unknown';
	}

	function enableWithTemplate() {
		if (!generation) return;
		tracker.enableOak(
			generation.id,
			oakTemplateSections(generation.number).map((name) => ({ name }))
		);
		toast.push('Professor Oak Challenge enabled.');
	}

	function enableBlank() {
		if (!generation) return;
		tracker.enableOak(generation.id, [{ name: 'Pre-Badge 1' }]);
		toast.push('Professor Oak Challenge enabled.');
	}

	async function disableTracker() {
		if (!generation?.oak) return;
		const ok = await confirmDialog.ask({
			title: 'Disable the Professor Oak Challenge?',
			message:
				'All sections, entries and its changelog completion entries are removed from this browser.',
			confirmLabel: 'Disable tracker'
		});
		if (!ok) return;
		tracker.disableOak(generation.id);
		toast.push('Professor Oak Challenge disabled.');
	}
</script>

<svelte:head>
	<title>{tab === 'unown' ? 'Unown Dex' : 'Professor Oak Challenge'} — {generation?.name ?? 'Generation'} — 100% Pokémon</title>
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
			<span class="text-slate-800 dark:text-slate-200"
				>{tab === 'unown' ? 'Unown Dex' : 'Professor Oak Challenge'}</span
			>
		</div>

		<nav
			class="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800/60"
			aria-label="Professor Oak Challenge views"
		>
			<a
				href="/gen/{generation.id}/oak"
				aria-current={tab === 'oak' ? 'page' : undefined}
				class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold no-underline transition-colors {tab ===
				'oak'
					? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
					: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
			>
				<FlaskConical class="size-4" /> Oak Challenge
				{#if counts}
					<span class="rounded-full bg-slate-200/70 px-1.5 text-[10px] tabular-nums dark:bg-slate-700">
						{counts.caught}/{counts.total}
					</span>
				{/if}
			</a>
			<a
				href="/gen/{generation.id}/oak?tab=unown"
				aria-current={tab === 'unown' ? 'page' : undefined}
				title={unownEnabled ? undefined : 'Unown Dex is disabled — open this tab to enable it'}
				class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold no-underline transition-colors {tab ===
				'unown'
					? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
					: unownEnabled
						? 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
						: 'text-slate-400 opacity-70 hover:opacity-100 dark:text-slate-500'}"
			>
				{#if unownEnabled}
					<Eye class="size-4" />
				{:else}
					<EyeOff class="size-4" />
				{/if}
				Unown Dex
				{#if unownCounts}
					<span class="rounded-full bg-slate-200/70 px-1.5 text-[10px] tabular-nums dark:bg-slate-700">
						{unownCounts.caught}/{unownCounts.total}
					</span>
				{:else}
					<span
						class="rounded-full border border-dashed border-slate-300 px-1.5 text-[10px] font-bold tracking-wide text-slate-400 uppercase dark:border-slate-600 dark:text-slate-500"
						>Off</span
					>
				{/if}
			</a>
		</nav>

		{#if tab === 'unown'}
			<UnownDexPanel genId={generation.id} dex={generation.unown} {accent} />
		{:else if !oak}
			<div class="mx-auto max-w-2xl py-6 text-center">
				<FlaskConical class="mx-auto size-9 text-slate-400 dark:text-slate-500" />
				<h1 class="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
					Professor Oak Challenge
				</h1>
				<p class="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
					Track every Pokémon required before each story section. Click tiles to mark them caught,
					flag the ones still waiting to evolve, and assign each catch to the right game.
				</p>
				<div class="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
					<button type="button" class={btnPrimary} onclick={enableWithTemplate}>
						<Plus class="size-4" /> Start with section template
					</button>
					<button type="button" class={btnSecondary} onclick={enableBlank}>
						Start from scratch
					</button>
				</div>
				<p class="mt-3 text-xs text-slate-500 dark:text-slate-400">
					The template creates Pre-Badge sections for this generation plus Pre-Elite Four and
					Post-Game — all renamable. Everything stays in this browser.
				</p>
			</div>
		{:else}
			<div class="{card} relative overflow-hidden p-5 sm:p-6">
				<div
					class="pointer-events-none absolute inset-x-0 top-0 h-1"
					style="background-color: {accent}"
				></div>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0">
						<p class="text-[10px] font-bold tracking-[0.18em] uppercase" style="color: {accent}">
							Professor Oak Challenge
						</p>
						<h1 class="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
							{generation.name}
						</h1>
						<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
							{counts?.caught ?? 0} of {counts?.total ?? 0} caught
							{#if counts && counts.evolve > 0}
								· <span class="font-semibold text-amber-700 dark:text-amber-400"
									>{counts.evolve} waiting to evolve</span
								>
							{/if}
							{#if counts && counts.todo > 0}· {counts.todo} to catch{/if}
						</p>
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each split as bucket (bucket.gameId ?? 'unassigned')}
								<span
									class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
								>
									{gameLabel(bucket.gameId)} {bucket.counts.caught}/{bucket.counts.total}
								</span>
							{/each}
						</div>
					</div>
					<PokeballProgress percent={percent} size={88} {accent} />
				</div>

				<div class="mt-4">
					<ProgressBar {percent} accent={oakProgressColor(percent)} />
				</div>

				{#if ui.editMode}
					<div class="mt-4 flex flex-wrap items-center justify-end gap-3">
						<div class="flex flex-wrap gap-2">
							<button type="button" class={btnSecondary} onclick={() => (addingSection = true)}>
								<Plus class="size-4" /> Add section
							</button>
							<button type="button" class={btnDanger} onclick={disableTracker}>
								Disable tracker
							</button>
						</div>
					</div>
				{/if}

				<p class="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
					Click a Pokémon to toggle caught. Use the arrow on a tile to flag it as waiting to evolve,
					or the link icon to open its generation-specific Serebii Pokédex page. New entries start as
					<span class="font-semibold">Any game</span> — in edit mode, open the tile badge to choose
					every game it can be caught in, or select tiles in a section and add a game in bulk.
				</p>
			</div>

			<div class="space-y-3">
				{#each oak.sections as section (section.id)}
					<OakSectionCard {section} genId={generation.id} {games} {accent} generationNumber={generation.number} />
				{/each}

				{#if oak.sections.length === 0}
					<div class="{card} p-8 text-center">
						<p class="text-sm text-slate-500 dark:text-slate-400">
							No sections yet. Add one to start listing Pokémon.
						</p>
						<button
							type="button"
							class="{btnPrimary} mt-3"
							onclick={() => (addingSection = true)}
						>
							<Plus class="size-4" /> Add section
						</button>
					</div>
				{/if}
			</div>
		{/if}
	</div>
{/if}

{#if addingSection && generation}
	<OakSectionForm
		onclose={() => (addingSection = false)}
		onsubmit={(name) => {
			tracker.addOakSection(generation.id, name);
			addingSection = false;
		}}
	/>
{/if}
