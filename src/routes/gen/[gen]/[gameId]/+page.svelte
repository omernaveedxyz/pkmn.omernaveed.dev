<script lang="ts">
	import { ArrowLeft, ChevronDown, ChevronUp, ExternalLink, Pencil, Trash2 } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Badge from '#lib/components/Badge.svelte';
	import ChecklistPanel from '#lib/components/ChecklistPanel.svelte';
	import GameForm from '#lib/components/GameForm.svelte';
	import PokeballProgress from '#lib/components/PokeballProgress.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import ReferenceForm from '#lib/components/ReferenceForm.svelte';
	import ReferenceList from '#lib/components/ReferenceList.svelte';
	import { gameCounts, gamePlaytime, percentOf } from '#lib/data/completion';
	import { formatPlaytime } from '#lib/data/dates';
	import { tracker } from '#lib/data/store.svelte';
	import { genAccent, gameSprite } from '#lib/ui/accents';
	import { renderInline } from '#lib/ui/markdown';
	import { card, iconButton } from '#lib/ui/classes';
	import { ui } from '#lib/ui/state.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import type { Reference } from '#lib/types';

	let genId = $derived(page.params.gen ?? '');
	let gameId = $derived(page.params.gameId ?? '');
	let generation = $derived(tracker.getGeneration(genId));
	let game = $derived(generation ? tracker.getGame(genId, gameId) : undefined);
	let counts = $derived(game ? gameCounts(game) : null);
	let percent = $derived(counts ? percentOf(counts) : 0);
	let accent = $derived(genAccent(generation?.number ?? 1));
	let playtime = $derived(game ? gamePlaytime(game) : null);
	let sprite = $derived(game ? gameSprite(game.title) : null);

	let gameDialog = $state(false);
	let referenceDialog = $state<{ open: boolean; editing?: string }>({ open: false });

	async function removeGame() {
		if (!game || !generation) return;
		const ok = await confirmDialog.ask({
			title: `Delete ${game.title}?`,
			message: 'Its checklist and references are removed. Changelog history is kept.'
		});
		if (ok) {
			const target = generation.id;
			tracker.deleteGame(target, game.id);
			await goto(`/gen/${target}`);
		}
	}

	async function removeReference(reference: Reference) {
		if (!game || !generation) return;
		const ok = await confirmDialog.ask({
			title: `Remove "${reference.label}"?`,
			message: 'This only removes the link from this game.'
		});
		if (ok) tracker.deleteReference(generation.id, game.id, reference.id);
	}
</script>

<svelte:head>
	<title>{game?.title ?? 'Game'} — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="h-40 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
{:else if !generation || !game}
	<div class="mx-auto max-w-md py-16 text-center">
		<h1 class="text-xl font-bold">Game not found</h1>
		<p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
			It may have been deleted, or this browser has no data. Progress is local to each browser.
		</p>
		<a class="mt-4 inline-block text-sm font-semibold underline" href="/">Back to dashboard</a>
	</div>
{:else}
	<div class="space-y-6">
		<div class="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
			<a href="/" class="hover:text-slate-800 dark:hover:text-slate-200">Dashboard</a>
			<span>/</span>
			<a href="/gen/{generation.id}" class="hover:text-slate-800 dark:hover:text-slate-200">{generation.name}</a>
			<span>/</span>
			<span class="text-slate-800 dark:text-slate-200">{game.title}</span>
		</div>

		<div class="{card} relative overflow-hidden p-5 sm:p-6">
			<div
				class="pointer-events-none absolute inset-x-0 top-0 h-1"
				style="background-color: {accent}"
			></div>
			<div class="flex flex-wrap items-start justify-between gap-4">
				<div class="flex min-w-0 items-start gap-4">
					{#if sprite}
						<img
							src={sprite}
							alt=""
							class="size-16 shrink-0 [image-rendering:pixelated]"
							loading="lazy"
						/>
					{:else}
						<div class="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-800">
							🎮
						</div>
					{/if}
					<div class="min-w-0">
						<p class="text-[10px] font-bold tracking-[0.18em] uppercase" style="color: {accent}">
							{generation.number}.{game.order}
						</p>
						<h1 class="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-3xl">{game.title}</h1>
						<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
							<Badge role={game.role} language={game.language} />
						</div>
						{#if game.goal}
							<p class="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
								{@html renderInline(game.goal)}
								{#if game.goalUrl}
									<a
										href={game.goalUrl}
										target="_blank"
										rel="noreferrer"
										class="ml-1 inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 align-middle text-[11px] font-semibold whitespace-nowrap text-slate-600 no-underline transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
									>
										Reference <ExternalLink class="size-3" />
									</a>
								{/if}
							</p>
						{/if}
					</div>
				</div>

				<div class="flex items-center gap-4">
					<PokeballProgress percent={percent} size={84} {accent} label={playtime ? `${formatPlaytime(playtime)} played` : undefined} />
					{#if ui.editMode}
						<div class="flex flex-col gap-1">
							<button type="button" class={iconButton} title="Edit game" onclick={() => (gameDialog = true)}>
								<Pencil class="size-4" />
							</button>
							<button
								type="button"
								class={iconButton}
								title="Move up"
								onclick={() => tracker.moveGame(generation.id, game.id, -1)}
							>
								<ChevronUp class="size-4" />
							</button>
							<button
								type="button"
								class={iconButton}
								title="Move down"
								onclick={() => tracker.moveGame(generation.id, game.id, 1)}
							>
								<ChevronDown class="size-4" />
							</button>
							<button
								type="button"
								class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
								title="Delete game"
								onclick={removeGame}
							>
								<Trash2 class="size-4" />
							</button>
						</div>
					{/if}
				</div>
			</div>

			<div class="mt-4">
				<ProgressBar {percent} {accent} />
				<p class="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
					{counts?.done} done · {counts?.todo} to go · {counts?.deferred} deferred
				</p>
			</div>
		</div>

		<div class="{card} p-5 sm:p-6">
			<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
					Checklist
				</h2>
				<p class="text-[11px] text-slate-400 dark:text-slate-500">
					Completed items are logged to the changelog automatically.
				</p>
			</div>
			<ChecklistPanel {game} genId={generation.id} {accent} editable={ui.editMode} />
		</div>

		<div class="{card} p-5">
			<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				References
			</h2>
			<div class="mt-2">
				<ReferenceList
					references={game.references}
					editable={ui.editMode}
					onadd={() => (referenceDialog = { open: true })}
					onedit={(reference) => (referenceDialog = { open: true, editing: reference.id })}
					ondelete={removeReference}
					onmove={(reference, direction) =>
						tracker.moveReference(generation.id, game.id, reference.id, direction)}
				/>
			</div>
		</div>
	</div>
{/if}

{#if game && generation && gameDialog}
	<GameForm
		{game}
		onclose={() => (gameDialog = false)}
		onsubmit={(values) => {
			tracker.updateGame(generation.id, game.id, values);
			gameDialog = false;
		}}
	/>
{/if}

{#if game && generation && referenceDialog.open}
	<ReferenceForm
		reference={referenceDialog.editing
			? game.references.find((reference) => reference.id === referenceDialog.editing)
			: undefined}
		onclose={() => (referenceDialog = { open: false })}
		onsubmit={(values) => {
			if (referenceDialog.editing)
				tracker.updateReference(generation.id, game.id, referenceDialog.editing, values);
			else tracker.addReference(generation.id, game.id, values);
			referenceDialog = { open: false };
		}}
	/>
{/if}
