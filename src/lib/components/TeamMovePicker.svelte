<script lang="ts">
	import { ExternalLink } from '@lucide/svelte';
	import { legalMoves, movePowerLabel, type TeamMove } from '#lib/data/team';
	import { serebiiMoveUrl } from '#lib/data/team-meta';
	import { teamInput } from '#lib/ui/team-classes';
	import { typeChipClass } from '#lib/ui/type-colors';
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
				return (
					!needle ||
					move.name.toLowerCase().includes(needle) ||
					move.type.toLowerCase().includes(needle)
				);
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
		class={teamInput}
		bind:value={query}
		placeholder="Search moves by name or type…"
		autofocus
	/>
	<div class="mt-3 grid max-h-96 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
		{#each results as move (move.id)}
			{@const moveUrl = serebiiMoveUrl(move.name, generation)}
			<div
				class="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
			>
				<button type="button" class="min-w-0 flex-1 text-left" onclick={() => onpick(move)}>
					<span class="block truncate text-sm font-semibold">{move.name}</span>
					<span class="text-[11px] text-slate-400">{detail(move)}</span>
				</button>
				<span
					class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold {typeChipClass(move.type)}"
					>{move.type}</span
				>
				{#if moveUrl}
					<a
						href={moveUrl}
						target="_blank"
						rel="noreferrer"
						class="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
						title="Serebii move page — {move.name}"
						aria-label="Serebii page for {move.name}"
					>
						<ExternalLink class="size-3.5" />
					</a>
				{/if}
			</div>
		{:else}
			<p class="col-span-full py-6 text-center text-sm text-slate-500 dark:text-slate-400">
				No moves match.
			</p>
		{/each}
	</div>
	<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
		Only moves {speciesName} can learn in this generation are listed.
	</p>
</Modal>
