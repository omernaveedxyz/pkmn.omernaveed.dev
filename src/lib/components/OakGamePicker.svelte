<script lang="ts">
	import type { Game, OakEntry } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { btnPrimary, btnSecondary } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		genId: string;
		sectionId: string;
		entry: OakEntry;
		games: Game[];
		onclose: () => void;
	}

	let { genId, sectionId, entry, games, onclose }: Props = $props();

	let selected = $state<string[]>([...(entry.gameIds ?? [])]);

	function toggle(gameId: string) {
		selected = selected.includes(gameId)
			? selected.filter((candidate) => candidate !== gameId)
			: [...selected, gameId];
	}

	function save() {
		tracker.setOakEntryGames(genId, sectionId, entry.id, selected);
		onclose();
	}
</script>

<Modal open={true} title="Where can {entry.name} be caught?" {onclose} width="max-w-md">
	<div class="space-y-3">
		<p class="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
			Select every game where this Pokémon is available. Leave all unchecked for
			<span class="font-semibold">Any game</span>.
		</p>

		{#if games.length > 0}
			<div class="space-y-1.5">
				{#each games as game (game.id)}
					<label
						class="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
					>
						<input
							type="checkbox"
							class="size-4 accent-sky-600"
							checked={selected.includes(game.id)}
							onchange={() => toggle(game.id)}
						/>
						<span class="min-w-0 flex-1 truncate">{game.title}</span>
					</label>
				{/each}
			</div>
		{:else}
			<p class="text-sm text-slate-500 dark:text-slate-400">
				This generation has no games yet. Add a game first to record availability.
			</p>
		{/if}

		{#if selected.length > 0}
			<button
				type="button"
				class="text-xs font-semibold text-slate-500 underline underline-offset-2 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
				onclick={() => (selected = [])}
			>
				Clear selection (Any game)
			</button>
		{/if}
	</div>

	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="button" class={btnPrimary} onclick={save}>Save</button>
	{/snippet}
</Modal>
