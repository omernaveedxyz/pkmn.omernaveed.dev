<script lang="ts">
	import { ImagePlus } from '@lucide/svelte';
	import type { Game, Memory } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import { btnSecondary, card } from '#lib/ui/classes';
	import MemoryForm from './MemoryForm.svelte';
	import MemoryTile from './MemoryTile.svelte';
	import MemoryViewer from './MemoryViewer.svelte';

	interface Props {
		game: Game;
		genId: string;
	}

	let { game, genId }: Props = $props();

	let adding = $state(false);
	let editing = $state<Memory | null>(null);
	let viewing = $state<Memory | null>(null);

	let memories = $derived(game.memories);

	async function remove(memory: Memory) {
		const ok = await confirmDialog.ask({
			title: 'Delete this memory?',
			message: memory.caption
				? `"${memory.caption}" will be removed from this browser.`
				: 'The image will be removed from this browser.'
		});
		if (!ok) return;
		tracker.deleteMemory(genId, game.id, memory.id);
		if (viewing?.id === memory.id) viewing = null;
		if (editing?.id === memory.id) editing = null;
	}
</script>

<div class="{card} p-5 sm:p-6">
	<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				Memories
			</h2>
			<p class="text-[11px] text-slate-400 dark:text-slate-500">
				{memories.length} image{memories.length === 1 ? '' : 's'} · kept in this browser
			</p>
		</div>
		<button type="button" class={btnSecondary} onclick={() => (adding = true)}>
			<ImagePlus class="size-4" /> Add memory
		</button>
	</div>

	{#if memories.length}
		<div class="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
			{#each memories as memory (memory.id)}
				<MemoryTile
					{memory}
					editable={ui.editMode}
					onopen={() => (viewing = memory)}
					onedit={() => (editing = memory)}
					ondelete={() => remove(memory)}
					onmove={(direction) => tracker.moveMemory(genId, game.id, memory.id, direction)}
				/>
			{/each}
		</div>
	{:else}
		<p class="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
			No memories yet. Add screenshots of milestones, your final team, diplomas — anything worth
			remembering.
		</p>
	{/if}
</div>

{#if adding}
	<MemoryForm {genId} gameId={game.id} onclose={() => (adding = false)} />
{/if}

{#if editing}
	<MemoryForm {genId} gameId={game.id} memory={editing} onclose={() => (editing = null)} />
{/if}

{#if viewing}
	<MemoryViewer
		memory={viewing}
		{memories}
		onnavigate={(memory) => (viewing = memory)}
		onclose={() => (viewing = null)}
	/>
{/if}
