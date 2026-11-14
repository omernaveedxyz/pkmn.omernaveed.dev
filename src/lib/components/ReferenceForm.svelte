<script lang="ts">
	import type { Reference } from '#lib/types';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		reference?: Reference;
		onclose: () => void;
		onsubmit: (values: { label: string; url: string; note?: string }) => void;
	}

	let { reference, onclose, onsubmit }: Props = $props();

	let label = $state(reference?.label ?? '');
	let url = $state(reference?.url ?? '');
	let note = $state(reference?.note ?? '');

	function submit(event: SubmitEvent) {
		event.preventDefault();
		onsubmit({
			label: label.trim() || 'Untitled reference',
			url: url.trim(),
			note: note.trim() || undefined
		});
	}
</script>

<Modal open={true} title={reference ? 'Edit reference' : 'Add reference'} {onclose} width="max-w-md">
	<form id="reference-form" class="space-y-4" onsubmit={submit}>
		<div>
			<label class={labelClass} for="reference-label">Label</label>
			<input
				id="reference-label"
				class="{input} mt-1"
				bind:value={label}
				placeholder="e.g. Bulbapedia walkthrough"
				autofocus
			/>
		</div>
		<div>
			<label class={labelClass} for="reference-url">Link</label>
			<input
				id="reference-url"
				type="url"
				class="{input} mt-1"
				bind:value={url}
				placeholder="https://… (Google Drive, YouTube, guide, anything)"
			/>
			<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
				For Google Drive files, share them as “anyone with the link can view”.
			</p>
		</div>
		<div>
			<label class={labelClass} for="reference-note">Note (optional)</label>
			<input
				id="reference-note"
				class="{input} mt-1"
				bind:value={note}
				placeholder="What is this for?"
			/>
		</div>
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="reference-form" class={btnPrimary}>
			{reference ? 'Save changes' : 'Add reference'}
		</button>
	{/snippet}
</Modal>
