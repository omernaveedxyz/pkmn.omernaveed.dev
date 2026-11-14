<script lang="ts">
	import type { ChecklistItem } from '#lib/types';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		item?: ChecklistItem;
		onclose: () => void;
		onsubmit: (values: { label: string; url?: string; note?: string }) => void;
	}

	let { item, onclose, onsubmit }: Props = $props();

	let label = $state(item?.label ?? '');
	let url = $state(item?.url ?? '');
	let note = $state(item?.note ?? '');

	function submit(event: SubmitEvent) {
		event.preventDefault();
		onsubmit({
			label: label.trim() || 'Untitled item',
			url: url.trim() || undefined,
			note: note.trim() || undefined
		});
	}
</script>

<Modal open={true} title={item ? 'Edit item' : 'Add checklist item'} {onclose} width="max-w-md">
	<form id="item-form" class="space-y-4" onsubmit={submit}>
		<div>
			<label class={labelClass} for="item-label">Label</label>
			<input
				id="item-label"
				class="{input} mt-1"
				bind:value={label}
				placeholder="e.g. Pre-Badge 1 (Caught 29)"
				autofocus
			/>
		</div>
		<div>
			<label class={labelClass} for="item-url">Link (optional)</label>
			<input
				id="item-url"
				type="url"
				class="{input} mt-1"
				bind:value={url}
				placeholder="https://… guide or video for this item"
			/>
		</div>
		<div>
			<label class={labelClass} for="item-note">Note (optional)</label>
			<textarea
				id="item-note"
				class="{input} mt-1 min-h-20"
				bind:value={note}
				placeholder="Any detail worth remembering"
			></textarea>
		</div>
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="item-form" class={btnPrimary}>{item ? 'Save changes' : 'Add item'}</button>
	{/snippet}
</Modal>
