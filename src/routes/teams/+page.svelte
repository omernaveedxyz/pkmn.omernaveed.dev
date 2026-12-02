<script lang="ts">
	import { Plus, Swords } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import Modal from '#lib/components/Modal.svelte';
	import TeamCard from '#lib/components/TeamCard.svelte';
	import type { Team } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { TEAM_GENERATIONS, teamGenerationLabel } from '#lib/data/team-meta';
	import { card } from '#lib/ui/classes';
	import { teamButtonPrimary, teamButtonSecondary, teamInput, teamLabel } from '#lib/ui/team-classes';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { toast } from '#lib/ui/toast.svelte';

	let teams = $derived(tracker.teamsSorted());
	let createOpen = $state(false);
	let newTitle = $state('');
	let newGeneration = $state(1);

	function createTeam(event: SubmitEvent) {
		event.preventDefault();
		const team = tracker.addTeam({
			title: newTitle.trim() || 'New team',
			generation: Number(newGeneration)
		});
		createOpen = false;
		newTitle = '';
		void goto(`/teams/${team.id}`);
	}

	async function removeTeam(team: Team) {
		const ok = await confirmDialog.ask({
			title: `Delete "${team.title}"?`,
			message:
				'The team and its game assignments are removed. Tracking checklists and changelog history are kept.'
		});
		if (!ok) return;
		tracker.deleteTeam(team.id);
		toast.push('Team deleted.', 'info');
	}

	function duplicate(team: Team) {
		const copy = tracker.duplicateTeam(team.id);
		if (copy) {
			toast.push(`Duplicated "${team.title}".`);
			void goto(`/teams/${copy.id}`);
		}
	}
</script>

<svelte:head>
	<title>Teams — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
{:else}
	<div class="space-y-6">
		<div class="{card} relative overflow-hidden p-5 sm:p-6">
			<div
				class="pointer-events-none absolute inset-x-0 top-0 h-1"
				style="background: linear-gradient(90deg, #0ea5e9, #6366f1, #a855f7)"
			></div>
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0">
					<p class="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
						<Swords class="mr-1 inline size-3.5" /> Optional
					</p>
					<h1 class="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Team builder</h1>
					<p class="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
						Build six-Pokémon teams with generation-accurate stats, abilities, moves, items and
						sprites. Teams are independent of your tracking checklists — assign them to the games
						you play whenever you like.
					</p>
				</div>
				<button type="button" class={teamButtonPrimary} onclick={() => (createOpen = true)}>
					<Plus class="size-4" /> New team
				</button>
			</div>
		</div>

		{#if teams.length === 0}
			<div
				class="{card} flex flex-col items-center gap-3 px-6 py-16 text-center"
			>
				<span class="flex size-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
					<Swords class="size-6 text-slate-400" />
				</span>
				<div>
					<h2 class="text-base font-bold">No teams yet</h2>
					<p class="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
						Create a team, pick the generation you are building for, then fill the six slots with
						Pokémon, moves and items. You can also paste a Pokémon Showdown team.
					</p>
				</div>
				<button type="button" class={teamButtonPrimary} onclick={() => (createOpen = true)}>
					<Plus class="size-4" /> Create your first team
				</button>
			</div>
		{:else}
			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each teams as team (team.id)}
					<TeamCard {team} onduplicate={() => duplicate(team)} ondelete={() => removeTeam(team)} />
				{/each}
			</div>
		{/if}
	</div>
{/if}

{#if createOpen}
	<Modal open={true} title="New team" onclose={() => (createOpen = false)}>
		<form onsubmit={createTeam} class="space-y-3">
			<div>
				<label class={teamLabel} for="new-team-title">Title</label>
				<input
					id="new-team-title"
					class="{teamInput} mt-1"
					bind:value={newTitle}
					placeholder="e.g. Crystal — Elite Four run"
					autofocus
				/>
			</div>
			<div>
				<label class={teamLabel} for="new-team-generation">Building for</label>
				<select id="new-team-generation" class="{teamInput} mt-1" bind:value={newGeneration}>
					{#each TEAM_GENERATIONS as value (value)}
						<option {value}>{teamGenerationLabel(value)}</option>
					{/each}
				</select>
			</div>
			<div class="flex justify-end gap-2 pt-1">
				<button type="button" class={teamButtonSecondary} onclick={() => (createOpen = false)}>Cancel</button>
				<button type="submit" class={teamButtonPrimary}>Create team</button>
			</div>
		</form>
	</Modal>
{/if}
