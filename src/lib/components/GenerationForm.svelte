<script lang="ts">
	import type { Generation } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		generation?: Generation;
		onclose: () => void;
		onsubmit: (values: {
			number: number;
			name: string;
			hardware: string[];
			notes: string[];
		}) => void;
	}

	let { generation, onclose, onsubmit }: Props = $props();

	function nextNumber(): number {
		const used = tracker.data.generations
			.filter((candidate) => candidate.id !== generation?.id)
			.map((candidate) => candidate.number);
		return used.length ? Math.max(...used) + 1 : 1;
	}

	let number = $state(generation?.number ?? nextNumber());
	let name = $state(generation?.name ?? '');
	let hardware = $state((generation?.hardware ?? []).join('\n'));
	let notes = $state((generation?.notes ?? []).join('\n\n'));
	let error = $state('');

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const value = Number(number);
		if (!Number.isInteger(value) || value < 0) {
			error = 'Enter a whole number (0 or higher).';
			return;
		}
		const duplicate = tracker.data.generations.some(
			(candidate) => candidate.id !== generation?.id && candidate.number === value
		);
		if (duplicate) {
			error = `Generation ${value} already exists.`;
			return;
		}
		onsubmit({
			number: value,
			name: name.trim() || `Generation ${value}`,
			hardware: hardware
				.split('\n')
				.map((line) => line.trim())
				.filter(Boolean),
			notes: notes
				.split(/\n\s*\n/)
				.map((note) => note.trim())
				.filter(Boolean)
		});
	}
</script>

<Modal open={true} title={generation ? 'Edit generation' : 'New generation'} {onclose} width="max-w-lg">
	<form id="generation-form" class="space-y-4" onsubmit={submit}>
		<div class="grid grid-cols-3 gap-3">
			<div>
				<label class={labelClass} for="gen-number">Number</label>
				<input
					id="gen-number"
					type="number"
					min="0"
					step="1"
					class="{input} mt-1"
					bind:value={number}
					autofocus
				/>
			</div>
			<div class="col-span-2">
				<label class={labelClass} for="gen-name">Name</label>
				<input
					id="gen-name"
					class="{input} mt-1"
					bind:value={name}
					placeholder="e.g. Generation 1"
				/>
			</div>
		</div>
		<div>
			<label class={labelClass} for="gen-hardware">Hardware (one item per line)</label>
			<textarea
				id="gen-hardware"
				class="{input} mt-1 min-h-20"
				bind:value={hardware}
				placeholder={'Analogue Pocket\nLink Cable\nGBxCart RW'}
			></textarea>
		</div>
		<div>
			<label class={labelClass} for="gen-notes">Notes (markdown, blank line between notes)</label>
			<textarea
				id="gen-notes"
				class="{input} mt-1 min-h-24"
				bind:value={notes}
				placeholder="Trade compatibility, transfer logistics, exceptions…"
			></textarea>
		</div>
		{#if error}
			<p class="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
		{/if}
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="generation-form" class={btnPrimary}>
			{generation ? 'Save changes' : 'Create generation'}
		</button>
	{/snippet}
</Modal>
