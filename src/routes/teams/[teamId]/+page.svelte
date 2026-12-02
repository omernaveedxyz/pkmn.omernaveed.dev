<script lang="ts">
	import { ArrowLeft, Copy, Swords, Trash2, Upload } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Modal from '#lib/components/Modal.svelte';
	import TeamCoveragePanel from '#lib/components/TeamCoveragePanel.svelte';
	import TeamShowdownDialog from '#lib/components/TeamShowdownDialog.svelte';
	import TeamSlotCard from '#lib/components/TeamSlotCard.svelte';
	import TeamSpeciesPicker from '#lib/components/TeamSpeciesPicker.svelte';
	import type { TeamSlot } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { sanitizeSlot, type TeamSpecies } from '#lib/data/team';
	import { TEAM_GENERATIONS, teamGenerationLabel } from '#lib/data/team-meta';
	import { formatDate } from '#lib/data/dates';
	import {
		btnPrimary,
		btnSecondary,
		card,
		iconButton,
		input,
		label as labelClass
	} from '#lib/ui/classes';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { toast } from '#lib/ui/toast.svelte';

	let teamId = $derived(page.params.teamId ?? '');
	let team = $derived(tracker.getTeam(teamId));

	let speciesDialog = $state<number | null>(null);
	let showdownOpen = $state(false);
	let gamesOpen = $state(false);

	let gameGroups = $derived(
		tracker
			.generationsSorted()
			.map((generation) => ({ generation, games: tracker.gamesSorted(generation) }))
			.filter((group) => group.games.length > 0)
	);

	let assignedGames = $derived(
		(team?.gameIds ?? [])
			.map((id) => tracker.locateGame(id))
			.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
	);

	function updateTitle(event: Event) {
		if (!team) return;
		const value = (event.currentTarget as HTMLInputElement).value.trim();
		tracker.updateTeam(team.id, { title: value || 'Untitled team' });
	}

	function updateNotes(event: Event) {
		if (!team) return;
		const value = (event.currentTarget as HTMLTextAreaElement).value;
		tracker.updateTeam(team.id, { notes: value.trim() || undefined });
	}

	function changeGeneration(event: Event) {
		if (!team) return;
		const next = Number((event.currentTarget as HTMLSelectElement).value);
		if (!next || next === team.generation) return;
		const nextSlots = team.slots.map((slot) => sanitizeSlot(next, slot));
		const dropped = team.slots.filter((slot, index) => Boolean(slot) && !nextSlots[index]).length;
		tracker.setTeamGeneration(team.id, next, nextSlots);
		if (dropped > 0) {
			toast.push(
				`${dropped} Pokémon removed — not available in ${teamGenerationLabel(next)}.`,
				'info'
			);
		}
	}

	function pickSpecies(species: TeamSpecies) {
		if (!team || speciesDialog === null) return;
		tracker.setTeamSlot(team.id, speciesDialog, {
			speciesId: species.id,
			dex: species.dex,
			name: species.name,
			sprite: species.sprite,
			moves: []
		});
		toast.push(`${species.name} added.`);
		speciesDialog = null;
	}

	function changeSlot(index: number, patch: Partial<TeamSlot>) {
		if (!team) return;
		tracker.updateTeamSlot(team.id, index, patch);
	}

	async function removeSlot(index: number) {
		if (!team) return;
		const slot = team.slots[index];
		const ok = await confirmDialog.ask({
			title: `Remove ${slot?.name ?? 'this Pokémon'}?`,
			message: 'Its ability, item and moves are cleared from the slot.'
		});
		if (ok) tracker.setTeamSlot(team.id, index, null);
	}

	async function removeTeam() {
		if (!team) return;
		const ok = await confirmDialog.ask({
			title: `Delete "${team.title}"?`,
			message: 'The team and its game assignments are removed. Your tracking data is unaffected.'
		});
		if (!ok) return;
		tracker.deleteTeam(team.id);
		await goto('/teams');
	}

	async function duplicateTeam() {
		if (!team) return;
		const copy = tracker.duplicateTeam(team.id);
		if (copy) await goto(`/teams/${copy.id}`);
	}
</script>

<svelte:head>
	<title>{team?.title ?? 'Team'} — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
{:else if !team}
	<div class="mx-auto max-w-md py-16 text-center">
		<h1 class="text-xl font-bold">Team not found</h1>
		<p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
			It may have been deleted, or this browser has no data. Teams are stored locally.
		</p>
		<a class="mt-4 inline-block text-sm font-semibold underline" href="/teams">Back to teams</a>
	</div>
{:else}
	<div class="space-y-6">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<a
				href="/teams"
				class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
			>
				<ArrowLeft class="size-3.5" /> Teams
			</a>
			<div class="flex items-center gap-1.5">
				<button type="button" class={btnSecondary} onclick={() => (showdownOpen = true)}>
					<Upload class="size-3.5" /> Showdown
				</button>
				<button type="button" class={iconButton} title="Duplicate team" onclick={duplicateTeam}>
					<Copy class="size-4" />
				</button>
				<button
					type="button"
					class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
					title="Delete team"
					onclick={removeTeam}
				>
					<Trash2 class="size-4" />
				</button>
			</div>
		</div>

		<div class="{card} p-5 sm:p-6">
			<input
				class="w-full rounded-lg border border-transparent bg-transparent px-0 text-2xl font-extrabold tracking-tight transition-colors outline-none focus:border-b-slate-300 dark:focus:border-b-slate-700 sm:text-3xl"
				value={team.title}
				onchange={updateTitle}
				aria-label="Team title"
			/>
			<div class="mt-3 grid gap-3 sm:grid-cols-2">
				<div>
					<label class={labelClass} for="team-generation">Built for</label>
					<select
						id="team-generation"
						class="{input} mt-1"
						value={team.generation}
						onchange={changeGeneration}
					>
						{#each TEAM_GENERATIONS as value (value)}
							<option value={value}>{teamGenerationLabel(value)}</option>
						{/each}
					</select>
				</div>
				<div>
					<div class="flex items-center justify-between">
						<span class={labelClass}>Assigned games</span>
						<button
							type="button"
							class="text-[11px] font-semibold text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
							onclick={() => (gamesOpen = true)}
						>
							Assign
						</button>
					</div>
					<div class="mt-1 flex min-h-9 flex-wrap items-center gap-1">
						{#if assignedGames.length === 0}
							<span class="text-[11px] text-slate-400 dark:text-slate-500">
								Not assigned to any game.
							</span>
						{:else}
							{#each assignedGames as entry (entry.game.id)}
								<span class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold dark:bg-slate-800">
									{entry.game.title}
									<button
										type="button"
										class="rounded-full p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
										title="Unassign {entry.game.title}"
										onclick={() => tracker.toggleTeamGame(team.id, entry.game.id)}
									>
										×
									</button>
								</span>
							{/each}
						{/if}
					</div>
				</div>
			</div>
			<div class="mt-3">
				<label class={labelClass} for="team-notes">Notes</label>
				<textarea
					id="team-notes"
					class="{input} mt-1 min-h-16"
					value={team.notes ?? ''}
					placeholder="Why this team, EV plans, matchup notes…"
					onchange={updateNotes}
				></textarea>
			</div>
			<p class="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
				{team.slots.filter(Boolean).length} / 6 filled · updated {formatDate(team.updatedAt.slice(0, 10))}
			</p>
		</div>

		<div>
			<div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
				<h2 class="flex items-center gap-1.5 text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
					<Swords class="size-4" /> Line-up
				</h2>
				<p class="text-[11px] text-slate-400 dark:text-slate-500">
					Stats, types, abilities, moves and items follow {teamGenerationLabel(team.generation)}.
				</p>
			</div>
			<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{#each Array(6) as _, index (index)}
					<TeamSlotCard
						generation={team.generation}
						{index}
						slot={team.slots[index] ?? null}
						onpick={() => (speciesDialog = index)}
						onchange={(patch) => changeSlot(index, patch)}
						onremove={() => removeSlot(index)}
					/>
				{/each}
			</div>
		</div>

		<TeamCoveragePanel generation={team.generation} slots={team.slots} />
	</div>
{/if}

{#if team && speciesDialog !== null}
	<TeamSpeciesPicker
		generation={team.generation}
		onpick={pickSpecies}
		onclose={() => (speciesDialog = null)}
	/>
{/if}

{#if team && showdownOpen}
	<TeamShowdownDialog
		{team}
		onapply={(slots) => tracker.setTeamSlots(team.id, slots)}
		onclose={() => (showdownOpen = false)}
	/>
{/if}

{#if team && gamesOpen}
	<Modal open={true} title="Assign team to games" onclose={() => (gamesOpen = false)} width="max-w-lg">
		{#if gameGroups.length === 0}
			<p class="py-4 text-sm text-slate-500 dark:text-slate-400">
				You have no games yet. Create a generation and game from the tracker first.
			</p>
		{:else}
			<div class="max-h-96 space-y-3 overflow-y-auto pr-1">
				{#each gameGroups as group (group.generation.id)}
					<div>
						<p class="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
							{group.generation.name}
						</p>
						<div class="mt-1 space-y-1">
							{#each group.games as game (game.id)}
								{@const assigned = team.gameIds.includes(game.id)}
								<label
									class="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition-colors {assigned
										? 'border-slate-400 bg-slate-50 dark:border-slate-500 dark:bg-slate-800/60'
										: 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'}"
								>
									<input
										type="checkbox"
										class="size-4 accent-slate-900 dark:accent-slate-100"
										checked={assigned}
										onchange={() => tracker.toggleTeamGame(team.id, game.id)}
									/>
									<span class="min-w-0 flex-1 truncate">{game.title}</span>
								</label>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{/if}
		{#snippet footer()}
			<button type="button" class={btnPrimary} onclick={() => (gamesOpen = false)}>Done</button>
		{/snippet}
	</Modal>
{/if}
