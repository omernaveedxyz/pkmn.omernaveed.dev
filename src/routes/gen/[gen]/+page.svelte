<script lang="ts">
	import { ArrowLeft, CalendarDays, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import { page } from '$app/state';
	import Badge from '#lib/components/Badge.svelte';
	import GenerationForm from '#lib/components/GenerationForm.svelte';
	import GameForm from '#lib/components/GameForm.svelte';
	import GameIcon from '#lib/components/GameIcon.svelte';
	import OakChallengeCard from '#lib/components/OakChallengeCard.svelte';
	import UnownDexCard from '#lib/components/UnownDexCard.svelte';
	import PokeballProgress from '#lib/components/PokeballProgress.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import ReferenceForm from '#lib/components/ReferenceForm.svelte';
	import ReferenceList from '#lib/components/ReferenceList.svelte';
	import {
		gameCounts,
		gamePlaytime,
		generationCalendar,
		generationCounts,
		generationPlaytime,
		percentOf
	} from '#lib/data/completion';
	import { formatDateRange, formatPlaytime } from '#lib/data/dates';
	import { tracker } from '#lib/data/store.svelte';
	import { genAccent } from '#lib/ui/accents';
	import { renderMarkdown } from '#lib/ui/markdown';
	import { btnPrimary, card, iconButton } from '#lib/ui/classes';
	import { ui } from '#lib/ui/state.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import type { Reference } from '#lib/types';

	let genId = $derived(page.params.gen ?? '');
	let generation = $derived(tracker.getGeneration(genId));

	let counts = $derived(generation ? generationCounts(generation) : null);
	let percent = $derived(counts ? percentOf(counts) : 0);
	let accent = $derived(genAccent(generation?.number ?? 1));
	let games = $derived(generation ? tracker.gamesSorted(generation) : []);
	let calendar = $derived(generation ? generationCalendar(generation) : null);

	let genDialog = $state(false);
	let gameDialog = $state<{ open: boolean; editing?: string }>({ open: false });
	let referenceDialog = $state<{ open: boolean; editing?: string }>({ open: false });

	async function removeGeneration() {
		if (!generation) return;
		const ok = await confirmDialog.ask({
			title: `Delete ${generation.name}?`,
			message: 'All games, checklists and references in it are removed. Changelog history is kept.'
		});
		if (ok) {
			tracker.deleteGeneration(generation.id);
			location.href = '/';
		}
	}

	async function removeGame(gameId: string, title: string) {
		if (!generation) return;
		const ok = await confirmDialog.ask({
			title: `Delete ${title}?`,
			message: 'Its checklist and references are removed. Changelog history is kept.'
		});
		if (ok) tracker.deleteGame(generation.id, gameId);
	}

	async function removeReference(reference: Reference) {
		if (!generation) return;
		const ok = await confirmDialog.ask({
			title: `Remove "${reference.label}"?`,
			message: 'This only removes the reference link from the generation overview.'
		});
		if (ok) tracker.deleteReference(generation.id, null, reference.id);
	}
</script>

<svelte:head>
	<title>{generation?.name ?? 'Generation'} — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
{:else if !generation}
	<div class="mx-auto max-w-md py-16 text-center">
		<h1 class="text-xl font-bold">Generation not found</h1>
		<p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
			It may have been deleted, or this browser has no data. Progress is local to each browser.
		</p>
		<a class="mt-4 inline-block text-sm font-semibold underline" href="/">Back to dashboard</a>
	</div>
{:else}
	<div class="space-y-6">
		<div>
			<a
				href="/"
				class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
			>
				<ArrowLeft class="size-3.5" /> Dashboard
			</a>
		</div>

		<div class="{card} relative overflow-hidden p-5 sm:p-6">
			<div
				class="pointer-events-none absolute inset-x-0 top-0 h-1"
				style="background-color: {accent}"
			></div>
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="min-w-0">
					<p class="text-[10px] font-bold tracking-[0.18em] uppercase" style="color: {accent}">
						{generation.number === 0 ? 'Example generation' : `Generation ${generation.number}`}
					</p>
					<h1 class="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
						{generation.name}
					</h1>
					<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
						{games.length} game{games.length === 1 ? '' : 's'}
						{#if generationPlaytime(generation) > 0}
							· {formatPlaytime(generationPlaytime(generation))} played
						{/if}
						· {counts?.done} / {(counts?.done ?? 0) + (counts?.todo ?? 0)} actionable items
					</p>
					{#if generation.startDate}
						<p
							class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
						>
							<CalendarDays class="size-3.5" />
							{formatDateRange(generation.startDate, generation.endDate)}
							{#if calendar}
								<span class="text-slate-300 dark:text-slate-600">·</span>
								<span
									>{calendar.days} day{calendar.days === 1 ? '' : 's'}{calendar.ongoing
										? ' so far'
										: ''}</span
								>
							{/if}
						</p>
					{/if}
				</div>
				<div class="flex items-center gap-4">
					<PokeballProgress percent={percent} size={84} {accent} />
					{#if ui.editMode}
						<div class="flex flex-col gap-1">
							<button type="button" class={iconButton} title="Edit generation" onclick={() => (genDialog = true)}>
								<Pencil class="size-4" />
							</button>
							<button
								type="button"
								class={iconButton}
								title="Move up"
								onclick={() => tracker.moveGeneration(generation.id, -1)}
							>
								<ChevronUp class="size-4" />
							</button>
							<button
								type="button"
								class={iconButton}
								title="Move down"
								onclick={() => tracker.moveGeneration(generation.id, 1)}
							>
								<ChevronDown class="size-4" />
							</button>
							<button
								type="button"
								class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
								title="Delete generation"
								onclick={removeGeneration}
							>
								<Trash2 class="size-4" />
							</button>
						</div>
					{/if}
				</div>
			</div>

			<div class="mt-4">
				<ProgressBar {percent} {accent} />
			</div>

			{#if generation.hardware.length}
				<div class="mt-4 flex flex-wrap gap-1.5">
					{#each generation.hardware as item}
						<span
							class="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
						>
							{item}
						</span>
					{/each}
				</div>
			{/if}

			{#if generation.notes.length}
				<div class="prose prose-sm prose-slate mt-4 max-w-none dark:prose-invert">
					{#each generation.notes as note}
						{@html renderMarkdown(note)}
					{/each}
				</div>
			{/if}
		</div>

		<UnownDexCard {generation} />

		<section>
			<div class="mb-3 flex items-center justify-between">
				<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
					Games
				</h2>
				{#if ui.editMode}
					<button
						type="button"
						class="{btnPrimary} px-2.5 py-1.5 text-xs"
						onclick={() => (gameDialog = { open: true })}
					>
						<Plus class="size-3.5" /> Add game
					</button>
				{/if}
			</div>

			<div class="grid gap-4 sm:grid-cols-2">
				{#each games as game (game.id)}
					{@const gameStat = gameCounts(game)}
					<div class="{card} relative flex flex-col gap-3 p-4">
						<div class="flex items-start gap-3">
							<GameIcon {game} sizeClass="size-12" />
							<div class="min-w-0 flex-1">
								<p class="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
									{generation.number}.{game.order}
								</p>
								<h3 class="text-sm font-bold leading-snug">
									<a href="/gen/{generation.id}/{game.id}" class="after:absolute after:inset-0">
										{game.title}
									</a>
								</h3>
								<div class="mt-1 flex flex-wrap items-center gap-1.5">
									<Badge role={game.role} language={game.language} />
								</div>
							</div>
							<PokeballProgress percent={percentOf(gameStat)} size={56} {accent} />
						</div>

						<div>
							<ProgressBar percent={percentOf(gameStat)} {accent} />
							<p class="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
								{gameStat.done} / {gameStat.done + gameStat.todo} actionable
								{#if gameStat.deferred > 0}· {gameStat.deferred} deferred{/if}
								{#if gamePlaytime(game)}· {formatPlaytime(gamePlaytime(game))}{/if}
							</p>
						</div>

						{#if ui.editMode}
							<div class="relative z-10 flex items-center gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
								<button
									type="button"
									class={iconButton}
									title="Edit game"
									onclick={() => (gameDialog = { open: true, editing: game.id })}
								>
									<Pencil class="size-3.5" />
								</button>
								<button
									type="button"
									class={iconButton}
									title="Move up"
									onclick={() => tracker.moveGame(generation.id, game.id, -1)}
								>
									<ChevronUp class="size-3.5" />
								</button>
								<button
									type="button"
									class={iconButton}
									title="Move down"
									onclick={() => tracker.moveGame(generation.id, game.id, 1)}
								>
									<ChevronDown class="size-3.5" />
								</button>
								<button
									type="button"
									class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
									title="Delete game"
									onclick={() => removeGame(game.id, game.title)}
								>
									<Trash2 class="size-3.5" />
								</button>
							</div>
						{/if}
					</div>
				{/each}

				{#if ui.editMode}
					<button
						type="button"
						class="flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-500 transition-colors hover:border-slate-400 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-200"
						onclick={() => (gameDialog = { open: true })}
					>
						<Plus class="size-5" /> Add game
					</button>
				{/if}
			</div>
		</section>

		<OakChallengeCard {generation} />

		<section class="{card} p-5">
			<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				References
			</h2>
			<div class="mt-2">
				<ReferenceList
					references={generation.references}
					editable={ui.editMode}
					onadd={() => (referenceDialog = { open: true })}
					onedit={(reference) => (referenceDialog = { open: true, editing: reference.id })}
					ondelete={removeReference}
					onmove={(reference, direction) =>
						tracker.moveReference(generation.id, null, reference.id, direction)}
				/>
			</div>
		</section>
	</div>
{/if}

{#if generation && genDialog}
	<GenerationForm
		generation={generation}
		onclose={() => (genDialog = false)}
		onsubmit={(values) => {
			tracker.updateGeneration(generation.id, values);
			genDialog = false;
		}}
	/>
{/if}

{#if generation && gameDialog.open}
	<GameForm
		game={gameDialog.editing ? tracker.getGame(generation.id, gameDialog.editing) : undefined}
		onclose={() => (gameDialog = { open: false })}
		onsubmit={(values) => {
			if (gameDialog.editing) tracker.updateGame(generation.id, gameDialog.editing, values);
			else tracker.addGame(generation.id, values);
			gameDialog = { open: false };
		}}
	/>
{/if}

{#if generation && referenceDialog.open}
	<ReferenceForm
		reference={referenceDialog.editing
			? generation.references.find((reference) => reference.id === referenceDialog.editing)
			: undefined}
		onclose={() => (referenceDialog = { open: false })}
		onsubmit={(values) => {
			if (referenceDialog.editing)
				tracker.updateReference(generation.id, null, referenceDialog.editing, values);
			else tracker.addReference(generation.id, null, values);
			referenceDialog = { open: false };
		}}
	/>
{/if}
