<script lang="ts">
	import { Plus, Swords } from '@lucide/svelte';
	import { tracker } from '#lib/data/store.svelte';
	import { teamGenerationLabel, teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';
	import { btnPrimary, btnSecondary, card } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		gameId: string;
	}

	let { gameId }: Props = $props();
	let assignOpen = $state(false);

	let teams = $derived(tracker.teamsForGame(gameId));
	let allTeams = $derived(tracker.teamsSorted());

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}
</script>

<div class="{card} p-5">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div class="flex items-center gap-2">
			<Swords class="size-4 text-slate-400" />
			<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				Teams
			</h2>
		</div>
		<button type="button" class={btnSecondary} onclick={() => (assignOpen = true)}>
			<Plus class="size-3.5" /> Assign team
		</button>
	</div>

	{#if teams.length === 0}
		<p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
			No teams are assigned to this game yet. Build one in the
			<a class="font-semibold underline" href="/teams">team builder</a> and assign it here.
		</p>
	{:else}
		<div class="mt-3 space-y-2">
			{#each teams as team (team.id)}
				<a
					href="/teams/{team.id}"
					class="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 no-underline transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/50"
				>
					<div class="flex shrink-0 items-center">
						{#each team.slots.slice(0, 6) as slot, index (index)}
							{#if slot}
								<img
									src={teamSpriteUrl(team.generation, slot.sprite)}
									data-dex={slot.dex}
									alt={slot.name}
									title={slot.name}
									class="-ml-1 size-8 object-contain first:ml-0 [image-rendering:pixelated]"
									loading="lazy"
									onerror={fallback}
								/>
							{:else}
								<span
									class="-ml-1 flex size-8 items-center justify-center rounded-full border border-dashed border-slate-300 text-[10px] text-slate-300 first:ml-0 dark:border-slate-700 dark:text-slate-600"
									aria-hidden="true">·</span
								>
							{/if}
						{/each}
					</div>
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-semibold">{team.title}</p>
						<p class="text-[11px] text-slate-500 dark:text-slate-400">
							{teamGenerationLabel(team.generation)}
						</p>
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>

{#if assignOpen}
	<Modal open={true} title="Assign teams to this game" onclose={() => (assignOpen = false)}>
		{#if allTeams.length === 0}
			<p class="py-4 text-sm text-slate-500 dark:text-slate-400">
				You have not built any teams yet.
				<a class="font-semibold underline" href="/teams">Open the team builder</a> to create one.
			</p>
		{:else}
			<div class="space-y-1.5">
				{#each allTeams as team (team.id)}
					{@const assigned = team.gameIds.includes(gameId)}
					<label
						class="flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors {assigned
							? 'border-slate-400 bg-slate-50 dark:border-slate-500 dark:bg-slate-800/60'
							: 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'}"
					>
						<input
							type="checkbox"
							class="size-4 accent-slate-900 dark:accent-slate-100"
							checked={assigned}
							onchange={() => tracker.toggleTeamGame(team.id, gameId)}
						/>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm font-semibold">{team.title}</span>
							<span class="text-[11px] text-slate-500 dark:text-slate-400"
								>{teamGenerationLabel(team.generation)}</span
							>
						</span>
					</label>
				{/each}
			</div>
		{/if}
		{#snippet footer()}
			<button type="button" class={btnPrimary} onclick={() => (assignOpen = false)}>Done</button>
		{/snippet}
	</Modal>
{/if}
