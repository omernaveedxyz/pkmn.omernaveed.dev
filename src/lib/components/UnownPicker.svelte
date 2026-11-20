<script lang="ts">
	import type { UnownForm } from '#lib/data/unown';
	import { UNOWN_FORMS, unownTrackedForms } from '#lib/data/unown';
	import { tracker } from '#lib/data/store.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnPrimary, btnSecondary } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		genId: string;
		sectionId: string;
		sectionName: string;
		onclose: () => void;
	}

	let { genId, sectionId, sectionName, onclose }: Props = $props();

	let selected = $state<string[]>([]);

	let tracked = $derived.by(() => {
		const dex = tracker.getGeneration(genId)?.oak?.unown;
		return dex ? unownTrackedForms(dex) : new Set<string>();
	});
	let available = $derived(UNOWN_FORMS.filter((form) => !tracked.has(form.id)));
	let selectedForms = $derived(
		UNOWN_FORMS.filter((form) => !tracked.has(form.id) && selected.includes(form.id))
	);

	function toggle(form: UnownForm) {
		if (tracked.has(form.id)) return;
		selected = selected.includes(form.id)
			? selected.filter((id) => id !== form.id)
			: [...selected, form.id];
	}

	function selectAll() {
		selected = available.map((form) => form.id);
	}

	function addSelected() {
		if (selectedForms.length === 0) return;
		const result = tracker.addUnownEntries(
			genId,
			sectionId,
			selectedForms.map((form) => form.id)
		);
		const summary = [`${result.added} added`];
		if (result.skipped > 0) summary.push(`${result.skipped} skipped`);
		toast.push(`${summary.join(', ')} to ${sectionName}.`);
		onclose();
	}
</script>

<Modal open={true} title="Add Unown to {sectionName}" {onclose} width="max-w-2xl">
	<div class="mb-3 flex flex-wrap items-center gap-2">
		<p class="mr-auto text-xs text-slate-500 dark:text-slate-400">
			Choose the forms for this stage. Forms already assigned to another stage are grayed out.
		</p>
		<button
			type="button"
			class="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
			onclick={selectAll}
			disabled={available.length === 0}
		>
			Select all available
		</button>
		<button
			type="button"
			class="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
			onclick={() => (selected = [])}
			disabled={selected.length === 0}
		>
			Clear
		</button>
	</div>

	<div class="grid max-h-96 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6 md:grid-cols-7">
		{#each UNOWN_FORMS as form (form.id)}
			{@const isTracked = tracked.has(form.id)}
			{@const isSelected = selected.includes(form.id)}
			<button
				type="button"
				onclick={() => toggle(form)}
				disabled={isTracked}
				title={isTracked ? 'Already assigned to a stage' : form.name}
				aria-label={form.name}
				aria-pressed={isSelected}
				class="relative flex flex-col items-center rounded-lg border p-1.5 transition-colors {isTracked
					? 'cursor-not-allowed border-slate-200 opacity-40 grayscale dark:border-slate-800'
					: isSelected
						? 'border-sky-400 bg-sky-50 ring-1 ring-sky-400/50 dark:border-sky-500 dark:bg-sky-500/10'
						: 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'}"
			>
				<img
					src={form.sprite}
					alt=""
					class="size-12 object-contain [image-rendering:pixelated]"
					loading="lazy"
				/>
				<span class="text-[11px] font-semibold">{form.letter}</span>
				{#if isTracked}
					<span class="mt-0.5 text-[9px] font-semibold text-slate-400">Added</span>
				{:else if isSelected}
					<span
						class="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-sky-500 text-[9px] font-bold text-white"
					>
						✓
					</span>
				{/if}
			</button>
		{/each}
	</div>

	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button
			type="button"
			class={btnPrimary}
			onclick={addSelected}
			disabled={selectedForms.length === 0}
		>
			{selectedForms.length === 0
				? 'Select Unown'
				: `Add ${selectedForms.length === 1 ? '1 Unown' : `${selectedForms.length} Unown`}`}
		</button>
	{/snippet}
</Modal>
