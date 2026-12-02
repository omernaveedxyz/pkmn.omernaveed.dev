<script lang="ts">
	import { Copy, Trash2 } from '@lucide/svelte';
	import type { Team } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { teamGenerationLabel, teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';
	import { teamIconButton } from '#lib/ui/team-classes';

	interface Props {
		team: Team;
		onduplicate: () => void;
		ondelete: () => void;
	}

	let { team, onduplicate, ondelete }: Props = $props();

	let gameLabels = $derived(
		team.gameIds
			.map((gameId) => tracker.locateGame(gameId)?.game.title)
			.filter((title): title is string => Boolean(title))
	);

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}
</script>

<div class="group relative rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
	<a href="/teams/{team.id}" class="block no-underline">
		<div class="flex items-start justify-between gap-2">
			<div class="min-w-0">
				<h3 class="truncate text-base font-extrabold tracking-tight">{team.title}</h3>
				<p class="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
					{teamGenerationLabel(team.generation)}
				</p>
			</div>
		</div>

		<div class="mt-3 flex h-14 items-center">
			{#each team.slots as slot, index (index)}
				{#if slot}
					<img
						src={teamSpriteUrl(team.generation, slot.sprite)}
						data-dex={slot.dex}
						alt={slot.name}
						title={slot.name}
						class="size-12 object-contain [image-rendering:pixelated]"
						loading="lazy"
						onerror={fallback}
					/>
				{:else}
					<span
						class="mx-0.5 flex size-10 items-center justify-center rounded-full border border-dashed border-slate-200 text-slate-300 dark:border-slate-800 dark:text-slate-700"
						aria-hidden="true">·</span
					>
				{/if}
			{/each}
		</div>

		{#if gameLabels.length > 0}
			<p class="mt-2 truncate text-[11px] text-slate-500 dark:text-slate-400">
				Assigned to {gameLabels.join(', ')}
			</p>
		{:else}
			<p class="mt-2 text-[11px] text-slate-400 dark:text-slate-500">Not assigned to a game</p>
		{/if}
	</a>

	<div class="absolute top-3 right-3 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
		<button type="button" class={teamIconButton} title="Duplicate team" onclick={onduplicate}>
			<Copy class="size-4" />
		</button>
		<button
			type="button"
			class="{teamIconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
			title="Delete team"
			onclick={ondelete}
		>
			<Trash2 class="size-4" />
		</button>
	</div>
</div>
