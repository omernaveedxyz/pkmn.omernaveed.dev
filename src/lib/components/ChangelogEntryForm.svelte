<script lang="ts">
	import type { ChangelogEntry } from '#lib/types';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		entry?: ChangelogEntry;
		onclose: () => void;
		onsubmit: (values: { text: string; date: string }) => void;
	}

	let { entry, onclose, onsubmit }: Props = $props();

	let text = $state(entry?.text ?? '');
	let date = $state(entry?.date ?? new Date().toISOString().slice(0, 10));

	function submit(event: SubmitEvent) {
		event.preventDefault();
		onsubmit({ text: text.trim(), date: date || entry?.date || '' });
	}
</script>

<Modal open={true} title={entry ? 'Edit changelog entry' : 'Add changelog entry'} {onclose} width="max-w-md">
	<form id="entry-form" class="space-y-4" onsubmit={submit}>
		<div>
			<label class={labelClass} for="entry-text">Entry</label>
			<textarea
				id="entry-text"
				class="{input} mt-1 min-h-20"
				bind:value={text}
				placeholder="e.g. Soldered a new battery cell into Pokémon Blue (JPN)"
				autofocus
			></textarea>
		</div>
		<div>
			<label class={labelClass} for="entry-date">Date</label>
			<input id="entry-date" type="date" class="{input} mt-1" bind:value={date} />
		</div>
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="entry-form" class={btnPrimary}>Save</button>
	{/snippet}
</Modal>
