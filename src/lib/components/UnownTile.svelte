<script lang="ts">
	import { Check, Trash2 } from '@lucide/svelte';
	import type { UnownEntry } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { unownForm } from '#lib/data/unown';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { iconButton } from '#lib/ui/classes';

	interface Props {
		genId: string;
		sectionId: string;
		entry: UnownEntry;
		editable: boolean;
		selecting?: boolean;
		selected?: boolean;
		onselect?: () => void;
	}

	let {
		genId,
		sectionId,
		entry,
		editable,
		selecting = false,
		selected = false,
		onselect
	}: Props = $props();

	let form = $derived(unownForm(entry.form));
	let failed = $state(false);

	function handleClick() {
		if (selecting) {
			onselect?.();
			return;
		}
		tracker.setUnownEntryCaught(genId, sectionId, entry.id, !entry.caught);
	}

	async function removeEntry() {
		const ok = await confirmDialog.ask({
			title: `Remove Unown ${form?.letter ?? '?'}?`,
			message: 'The form is removed from this stage and no longer counts toward its progress.'
		});
		if (ok) tracker.deleteUnownEntry(genId, sectionId, entry.id);
	}
</script>

<div class="group relative" data-unown-entry={entry.id}>
	<button
		type="button"
		onclick={handleClick}
		aria-label={selecting
			? selected
				? `Deselect Unown ${form?.letter ?? '?'}`
				: `Select Unown ${form?.letter ?? '?'}`
			: `Unown ${form?.letter ?? '?'}`}
		aria-pressed={selecting ? selected : entry.caught}
		data-status={entry.caught ? 'caught' : 'todo'}
		data-selected={selected}
		class="relative flex w-full flex-col items-center gap-1 rounded-xl border p-2 pt-3 transition-colors {selected
			? 'border-sky-400 ring-2 ring-sky-400/60'
			: entry.caught
				? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10'
				: 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'}"
	>
		{#if form && !failed}
			<img
				src={form.sprite}
				alt=""
				draggable="false"
				class="pointer-events-none size-16 object-contain [image-rendering:pixelated]"
				loading="lazy"
				onerror={() => (failed = true)}
			/>
		{:else}
			<span class="flex size-16 items-center justify-center text-3xl font-extrabold">
				{form?.letter ?? '?'}
			</span>
		{/if}
		<span
			class="w-full truncate text-center text-[11px] leading-snug font-medium {entry.caught
				? 'text-slate-500 dark:text-slate-400'
				: 'text-slate-800 dark:text-slate-100'}"
		>
			{form?.letter ?? '?'}
		</span>

		{#if entry.caught}
			<span
				class="absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm"
			>
				<Check class="size-3.5" strokeWidth={3.5} />
			</span>
		{/if}
	</button>

	{#if selecting}
		<div
			class="absolute top-1 left-1 flex size-5 items-center justify-center rounded-full border-2 {selected
				? 'border-sky-500 bg-sky-500 text-white'
				: 'border-slate-300 bg-white/90 dark:border-slate-600 dark:bg-slate-900/90'}"
		>
			{#if selected}<Check class="size-3" strokeWidth={3.5} />{/if}
		</div>
	{:else if editable}
		<button
			type="button"
			class="{iconButton} absolute top-1 left-1 bg-white/90 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 dark:bg-slate-900/90"
			title="Remove from this stage"
			aria-label={`Remove Unown ${form?.letter ?? '?'} from this stage`}
			onclick={removeEntry}
		>
			<Trash2 class="size-3" />
		</button>
	{/if}
</div>
