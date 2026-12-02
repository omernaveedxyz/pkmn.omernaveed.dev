<script lang="ts">
	import { searchTeamSpecies, type TeamSpecies } from '#lib/data/team';
	import { teamGenerationLabel, teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';
	import { typeChipClass } from '#lib/ui/type-colors';
	import { teamInput } from '#lib/ui/team-classes';
	import Modal from './Modal.svelte';

	interface Props {
		generation: number;
		onpick: (species: TeamSpecies) => void;
		onclose: () => void;
	}

	let { generation, onpick, onclose }: Props = $props();
	let query = $state('');
	let results = $derived(searchTeamSpecies(generation, query, 60));

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}
</script>

<Modal open={true} title="Add Pokémon — {teamGenerationLabel(generation)}" {onclose} width="max-w-2xl">
	<label class="sr-only" for="team-species-search">Search Pokémon</label>
	<input
		id="team-species-search"
		class={teamInput}
		bind:value={query}
		placeholder="Search by name or dex number…"
		autofocus
	/>
	<div class="mt-3 grid max-h-96 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
		{#each results as species (species.id)}
			{@const snapshot = species.gens[generation]}
			<button
				type="button"
				onclick={() => onpick(species)}
				class="flex items-center gap-3 rounded-lg border border-slate-200 p-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
			>
				<img
					src={teamSpriteUrl(generation, species.sprite)}
					data-dex={species.dex}
					alt=""
					class="size-12 shrink-0 object-contain [image-rendering:pixelated]"
					loading="lazy"
					onerror={fallback}
				/>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-sm font-semibold">{species.name}</span>
					<span class="mt-1 flex flex-wrap items-center gap-1">
						<span class="text-[11px] text-slate-400 tabular-nums">#{species.dex}</span>
						{#each snapshot?.types ?? [] as type (type)}
							<span class="rounded-full px-2 py-0.5 text-[10px] font-bold {typeChipClass(type)}"
								>{type}</span
							>
						{/each}
					</span>
				</span>
			</button>
		{:else}
			<p class="col-span-full py-6 text-center text-sm text-slate-500 dark:text-slate-400">
				No Pokémon match that search in this generation.
			</p>
		{/each}
	</div>
	<p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
		Only Pokémon obtainable in this generation are shown, including formes that exist in it.
	</p>
</Modal>
