<script lang="ts">
	import { legalMoves, movePowerLabel, type TeamMove } from '#lib/data/team';
	import { typeChipClass } from '#lib/ui/type-colors';
	import { input } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		generation: number;
		speciesId: string;
		speciesName: string;
		exclude: string[];
		onpick: (move: TeamMove) => void;
		onclose: () => void;
	}

	let { generation, speciesId, speciesName, exclude, onpick, onclose }: Props = $props();
	let query = $state('');

	let moves = $derived(legalMoves(generation, speciesId));
	let excluded = $derived(new Set(exclude));
	let results = $derived(
		moves
			.filter((move) => !excluded.has(move.id))
			.filter((move) => {
				const needle = query.trim().toLowerCase();
				return !needle || move.name.toLowerCase().includes(needle) || move.type.toLowerCase().includes(needle);
			})
			.slice(0, 80)
	);

	function detail(move: TeamMove): string {
		const power = movePowerLabel(move);
		const accuracy = move.accuracy === true ? '—' : `${move.accuracy}%`;
		return `${power} · ${accuracy} · ${move.pp} PP`;
	}
</script>

<Modal open={true} title="Move for {speciesName}" {onclose} width="max-w-2xl">
	<label class="sr-only" for="team-move-search">Search moves</label>
	<input
		id="team-move-search"
		class={input}
		bind:value={query}
		placeholder="Search moves by name or type…"
		autofocus
	/>
	<div class="mt-3 grid max-h-96 grid-cols-1 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
		{#each results as move (move.id)}
			<button
				type="button"
				onclick={() => onpick(move)}
				class="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
			>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-sm font-medium">{move.name}</span>
					<span class="text-[10px] text-slate-400">{detail(move)}</span>
				</span>
				<span class="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold {typeChipClass(move.type)}"
					>{move.type}</span
				>
			</button>
		{:else}
			<p class="col-span-full py-6 text-center text-sm text-slate-500 dark:text-slate-400">
				No moves match.
			</p>
		{/each}
	</div>
	<p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
		Only moves {speciesName} can learn in this generation are listed.
	</p>
</Modal>
