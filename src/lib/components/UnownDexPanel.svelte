<script lang="ts">
	import { Eye, Plus } from '@lucide/svelte';
	import type { UnownDex } from '#lib/types';
	import { oakProgressColor } from '#lib/data/oak';
	import { unownDexCounts, unownPercent } from '#lib/data/unown';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnDanger, btnPrimary, btnSecondary, card } from '#lib/ui/classes';
	import OakSectionForm from './OakSectionForm.svelte';
	import PokeballProgress from './PokeballProgress.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import UnownSectionCard from './UnownSectionCard.svelte';

	interface Props {
		genId: string;
		dex?: UnownDex;
		accent: string;
	}

	let { genId, dex, accent }: Props = $props();

	let addingSection = $state(false);

	let counts = $derived(dex ? unownDexCounts(dex) : null);
	let percent = $derived(counts ? unownPercent(counts) : 0);

	function enable() {
		tracker.enableUnownDex(genId);
		toast.push('Unown Dex enabled with an independent first stage.');
	}

	async function disable() {
		const ok = await confirmDialog.ask({
			title: 'Disable the Unown Dex?',
			message:
				'All Unown stages, caught forms and its completion entries in the changelog are removed from this browser.',
			confirmLabel: 'Disable Unown Dex'
		});
		if (!ok) return;
		tracker.disableUnownDex(genId);
		toast.push('Unown Dex disabled.');
	}
</script>

<div id="unown-dex" class="scroll-mt-28 space-y-3">
	{#if !dex}
		<div class="{card} p-5 sm:p-6">
		<div class="flex items-start gap-3">
			<div
				class="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
			>
				<Eye class="size-5" />
			</div>
			<div class="min-w-0">
				<div class="flex flex-wrap items-center gap-2">
					<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
						Unown Dex
					</h2>
					<span
						class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400"
						>Optional</span
					>
				</div>
				<p class="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
					Track any of the 28 Unown forms (A–Z, ! and ?) for this generation. Unown stages are
					separate from your Oak sections — create as many as you like, give each a custom title, and
					assign only the forms you want to each one.
				</p>
				<button type="button" class="{btnSecondary} mt-3" onclick={enable}>
					<Eye class="size-4" /> Enable Unown Dex
				</button>
			</div>
		</div>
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
					Unown Dex · Optional
				</p>
				<h2 class="mt-1 text-xl font-extrabold tracking-tight sm:text-2xl">Unown forms</h2>
				<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
					{counts?.caught ?? 0} of {counts?.total ?? 0} caught
					{#if counts && counts.total > counts.caught}
						· {counts.total - counts.caught} to go
					{/if}
					· {dex.sections.length} stage{dex.sections.length === 1 ? '' : 's'}
				</p>
			</div>
			<PokeballProgress percent={percent} size={72} {accent} />
		</div>

		<div class="mt-4">
			<ProgressBar {percent} accent={oakProgressColor(percent)} />
		</div>

		{#if counts && counts.total === 0}
			<p class="mt-3 text-xs text-slate-500 dark:text-slate-400">
				No forms selected yet. Add Unown to a stage below to start this tracker.
			</p>
		{/if}

		<p class="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
			Stages are independent of your Oak sections. In edit mode you can add, rename, reorder or
			delete as many stages as you need.
		</p>

		{#if ui.editMode}
			<div class="mt-4 flex flex-wrap items-center justify-end gap-2">
				<button type="button" class={btnSecondary} onclick={() => (addingSection = true)}>
					<Plus class="size-4" /> Add stage
				</button>
				<button type="button" class={btnDanger} onclick={disable}>Disable Unown Dex</button>
			</div>
		{/if}
	</div>

	<div class="space-y-3">
		{#each dex.sections as section (section.id)}
			<UnownSectionCard {section} {genId} />
		{/each}

		{#if dex.sections.length === 0}
			<div class="{card} p-8 text-center">
				<p class="text-sm text-slate-500 dark:text-slate-400">
					No Unown stages yet. Add one, then choose the forms for it.
				</p>
				<button type="button" class="{btnPrimary} mt-3" onclick={() => (addingSection = true)}>
					<Plus class="size-4" /> Add stage
				</button>
			</div>
		{/if}
	</div>
{/if}
</div>

{#if addingSection}
	<OakSectionForm
		onclose={() => (addingSection = false)}
		onsubmit={(name) => {
			tracker.addUnownSection(genId, name);
			addingSection = false;
		}}
	/>
{/if}
