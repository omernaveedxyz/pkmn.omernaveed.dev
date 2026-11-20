<script lang="ts">
	import { Eye, EyeOff, Plus } from '@lucide/svelte';
	import type { UnownDex } from '#lib/types';
	import { oakProgressColor } from '#lib/data/oak';
	import { unownDexCounts, unownPercent, unownSectionCounts } from '#lib/data/unown';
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
		<div
			class="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900/40"
		>
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<p
							class="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase dark:text-slate-500"
						>
							Unown Dex
						</p>
						<span
							class="rounded-full border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-500 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
							>Disabled</span
						>
					</div>
					<h2
						class="mt-1 flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-500 sm:text-3xl dark:text-slate-400"
					>
						<EyeOff class="size-6" /> Unown forms
					</h2>
					<p class="mt-1 text-sm text-slate-500 dark:text-slate-500">
						0 of 0 caught · tracker off
					</p>
					<p class="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">
						Optional: choose which of the 28 Unown forms (A–Z, ! and ?) to hunt at each of your own
						stages. Enable it below to start tracking; stages are independent of your Oak sections.
					</p>
				</div>
				<div class="opacity-40 grayscale">
					<PokeballProgress percent={0} size={88} accent="#94a3b8" />
				</div>
			</div>

			<div class="mt-4 opacity-40">
				<ProgressBar percent={0} accent="#94a3b8" />
			</div>

			<div class="mt-4 flex flex-wrap items-center justify-end gap-2">
				<button type="button" class={btnPrimary} onclick={enable}>
					<Eye class="size-4" /> Enable Unown Dex
				</button>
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
						Unown Dex
					</p>
					<h2 class="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Unown forms</h2>
					<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
						{counts?.caught ?? 0} of {counts?.total ?? 0} caught
						{#if counts && counts.total > counts.caught}
							· <span class="font-semibold text-slate-700 dark:text-slate-300"
								>{counts.total - counts.caught} to catch</span
							>
						{/if}
						· {dex.sections.length} stage{dex.sections.length === 1 ? '' : 's'}
					</p>
					<div class="mt-2 flex flex-wrap gap-1.5">
						{#each dex.sections as section (section.id)}
							{@const sectionCounts = unownSectionCounts(section)}
							<span
								class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
							>
								{section.name} {sectionCounts.caught}/{sectionCounts.total}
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
							<Plus class="size-4" /> Add stage
						</button>
						<button type="button" class={btnDanger} onclick={disable}>Disable Unown Dex</button>
					</div>
				</div>
			{/if}

			<p class="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
				Click a form to toggle caught. Stages are independent of your Oak sections — in edit mode you can
				add, rename, reorder or delete as many as you need, and assign forms individually or several at
				once.
			</p>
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
