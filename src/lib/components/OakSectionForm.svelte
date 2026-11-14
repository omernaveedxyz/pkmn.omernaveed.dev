<script lang="ts">
	import type { OakSection } from '#lib/types';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		section?: OakSection;
		onclose: () => void;
		onsubmit: (name: string) => void;
	}

	let { section, onclose, onsubmit }: Props = $props();

	let name = $state(section?.name ?? '');
	let error = $state('');

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const value = name.trim();
		if (!value) {
			error = 'Give the section a name.';
			return;
		}
		onsubmit(value);
	}
</script>

<Modal open={true} title={section ? 'Rename section' : 'Add section'} {onclose} width="max-w-md">
	<form id="oak-section-form" class="space-y-4" onsubmit={submit}>
		<div>
			<label class={labelClass} for="oak-section-name">Section name</label>
			<input
				id="oak-section-name"
				class="{input} mt-1"
				bind:value={name}
				placeholder="e.g. Pre-Badge 3"
				autofocus
			/>
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
				Sections are shown in this order. You can reorder them later.
			</p>
		</div>
		{#if error}
			<p class="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
		{/if}
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="oak-section-form" class={btnPrimary}>
			{section ? 'Save' : 'Add section'}
		</button>
	{/snippet}
</Modal>
