<script lang="ts">
	import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import type { Game, OakSection } from '#lib/types';
	import {
		oakPercent,
		oakProgressColor,
		oakSectionCounts,
		shortGameLabel,
		sortOakEntries
	} from '#lib/data/oak';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnSecondary, card, iconButton } from '#lib/ui/classes';
	import OakPokemonPicker from './OakPokemonPicker.svelte';
	import OakSectionForm from './OakSectionForm.svelte';
	import OakTile from './OakTile.svelte';
	import ProgressBar from './ProgressBar.svelte';

	interface Props {
		section: OakSection;
		genId: string;
		games: Game[];
		accent: string;
		generationNumber: number;
	}

	let { section, genId, games, accent, generationNumber }: Props = $props();

	let collapsed = $state(false);
	let pickerOpen = $state(false);
	let renameOpen = $state(false);
	let selecting = $state(false);
	let selectedIds = $state<string[]>([]);
	let painting = $state(false);
	let paintTo = $state(true);
	let lastPointerType = $state('mouse');

	let counts = $derived(oakSectionCounts(section));
	let percent = $derived(oakPercent(counts));
	let complete = $derived(counts.total > 0 && counts.caught === counts.total);
	let displayEntries = $derived(sortOakEntries(section.entries));

	const gameChipClass =
		'rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';
	const removeChipClass =
		'rounded-full border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40';

	$effect(() => {
		if (!ui.editMode) {
			selecting = false;
			selectedIds = [];
		}
		if (!selecting) painting = false;
	});

	function toggleSelecting() {
		selecting = !selecting;
		if (!selecting) {
			selectedIds = [];
			painting = false;
		}
	}

	function selectClick(id: string, detail: number) {
		if (!selecting) return;
		if (detail === 0 || lastPointerType === 'touch') toggleSelected(id);
	}

	function startPaint(id: string, pointerType: string) {
		lastPointerType = pointerType;
		if (!selecting) return;
		if (pointerType !== 'mouse' && pointerType !== 'pen') {
			painting = false;
			return;
		}
		painting = true;
		paintTo = !selectedIds.includes(id);
		applyPaint(id);
	}

	function paintOver(id: string) {
		if (painting) applyPaint(id);
	}

	function handlePaintMove(event: PointerEvent) {
		if (!painting) return;
		const target = event.target;
		if (!(target instanceof Element)) return;
		const tile = target.closest('[data-oak-entry]');
		const id = tile?.getAttribute('data-oak-entry');
		if (id) paintOver(id);
	}

	function applyPaint(id: string) {
		const has = selectedIds.includes(id);
		if (paintTo && !has) {
			selectedIds = [...selectedIds, id];
		} else if (!paintTo && has) {
			selectedIds = selectedIds.filter((candidate) => candidate !== id);
		}
	}

	function stopPainting() {
		painting = false;
	}

	function toggleSelected(id: string) {
		selectedIds = selectedIds.includes(id)
			? selectedIds.filter((candidate) => candidate !== id)
			: [...selectedIds, id];
	}

	function selectAll() {
		selectedIds = section.entries.map((entry) => entry.id);
	}

	function clearSelection() {
		selectedIds = [];
	}

	function addGameSelected(gameId: string) {
		if (selectedIds.length === 0) return;
		tracker.addOakEntriesGame(genId, section.id, selectedIds, gameId);
		const game = games.find((candidate) => candidate.id === gameId);
		toast.push(
			`${selectedIds.length} Pokémon now available in ${game ? shortGameLabel(game.title) : 'that game'}.`
		);
		selectedIds = [];
		selecting = false;
	}

	function clearGamesSelected() {
		if (selectedIds.length === 0) return;
		tracker.clearOakEntriesGames(genId, section.id, selectedIds);
		toast.push(`${selectedIds.length} Pokémon set to Any game.`);
		selectedIds = [];
		selecting = false;
	}

	async function removeSelected() {
		if (selectedIds.length === 0) return;
		const count = selectedIds.length;
		const ok = await confirmDialog.ask({
			title: `Remove ${count} Pokémon?`,
			message: `They will be removed from ${section.name}. If the section was complete, its changelog entry is removed.`,
			confirmLabel: 'Remove'
		});
		if (!ok) return;
		tracker.deleteOakEntries(genId, section.id, selectedIds);
		toast.push(`${count} Pokémon removed.`);
		selectedIds = [];
		selecting = false;
	}

	async function removeSection() {
		const ok = await confirmDialog.ask({
			title: `Delete "${section.name}"?`,
			message:
				section.entries.length > 0
					? `Its ${section.entries.length} Pokémon entries are removed too, along with its completion entry in the changelog.`
					: 'The empty section is removed.'
		});
		if (ok) tracker.deleteOakSection(genId, section.id);
	}
</script>

<svelte:window onpointerup={stopPainting} onpointercancel={stopPainting} />

<section
	id="oak-{section.id}"
	class="{card} scroll-mt-28 target:ring-2 target:ring-amber-400/70"
>
	<div class="flex items-center gap-2 px-4 py-3">
		<button
			type="button"
			onclick={() => (collapsed = !collapsed)}
			class="flex min-w-0 flex-1 items-center gap-2 text-left"
			aria-expanded={!collapsed}
		>
			<ChevronDown
				class="size-4 shrink-0 text-slate-400 transition-transform {collapsed ? '-rotate-90' : ''}"
			/>
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-2">
					<h3 class="truncate text-sm font-bold">{section.name}</h3>
					{#if complete}
						<span
							class="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
							>Complete</span
						>
					{/if}
					{#if counts.evolve > 0}
						<span
							class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
							>{counts.evolve} to evolve</span
						>
					{/if}
				</div>
				<p class="text-[11px] text-slate-500 dark:text-slate-400">
					{counts.caught} / {counts.total} caught
					{#if counts.todo > 0}· {counts.todo} to catch{/if}
				</p>
			</div>
		</button>

		<div class="flex shrink-0 items-center gap-2">
			<div class="hidden w-24 md:block">
				<ProgressBar percent={percent} accent={oakProgressColor(percent)} />
			</div>
			<span class="w-10 text-right text-xs font-semibold tabular-nums">{percent}%</span>
			{#if ui.editMode}
				<div class="flex items-center gap-0.5 border-l border-slate-200 pl-1.5 dark:border-slate-800">
					<button
						type="button"
						class={iconButton}
						title="Rename section"
						aria-label="Rename section"
						onclick={() => (renameOpen = true)}
					>
						<Pencil class="size-3.5" />
					</button>
					<button
						type="button"
						class={iconButton}
						title="Move section up"
						aria-label="Move section up"
						onclick={() => tracker.moveOakSection(genId, section.id, -1)}
					>
						<ChevronUp class="size-3.5" />
					</button>
					<button
						type="button"
						class={iconButton}
						title="Move section down"
						aria-label="Move section down"
						onclick={() => tracker.moveOakSection(genId, section.id, 1)}
					>
						<ChevronDown class="size-3.5" />
					</button>
					<button
						type="button"
						class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
						title="Delete section"
						aria-label="Delete section"
						onclick={removeSection}
					>
						<Trash2 class="size-3.5" />
					</button>
				</div>
			{/if}
		</div>
	</div>

	{#if !collapsed}
		<div class="border-t border-slate-100 p-4 dark:border-slate-800">
			{#if section.entries.length > 0}
				{#if selecting && ui.editMode}
					<div
						class="mb-3 rounded-xl border border-sky-200 bg-sky-50/70 p-2 dark:border-sky-500/30 dark:bg-sky-500/10"
					>
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="mr-1 text-[11px] font-bold text-sky-900 dark:text-sky-200">
								{selectedIds.length} selected
							</span>
							<button type="button" class={gameChipClass} onclick={selectAll}>Select all</button>
							<button type="button" class={gameChipClass} onclick={clearSelection}>Clear</button>
							<span class="mx-1 text-[11px] text-slate-500 dark:text-slate-400">Add game</span>
							{#each games as game (game.id)}
								<button
									type="button"
									class={gameChipClass}
									onclick={() => addGameSelected(game.id)}
									disabled={selectedIds.length === 0}
								>
									{shortGameLabel(game.title)}
								</button>
							{/each}
							<button
								type="button"
								class={gameChipClass}
								onclick={clearGamesSelected}
								disabled={selectedIds.length === 0}
								title="Clear games (Any game)"
							>
								Any game
							</button>
							<button
								type="button"
								class={removeChipClass}
								onclick={removeSelected}
								disabled={selectedIds.length === 0}
							>
								Remove selected
							</button>
							<button
								type="button"
								class="ml-auto text-[11px] font-semibold text-sky-800 underline underline-offset-2 dark:text-sky-300"
								onclick={toggleSelecting}
							>
								Done
							</button>
						</div>
					</div>
				{/if}
				<div
					class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 {selecting
						? 'select-none'
						: ''}"
					onpointermove={handlePaintMove}
				>
					{#each displayEntries as entry (entry.id)}
						<OakTile
							{genId}
							sectionId={section.id}
							{entry}
							{games}
							{generationNumber}
							editable={ui.editMode}
							selecting={selecting && ui.editMode}
							selected={selectedIds.includes(entry.id)}
							onselect={(detail) => selectClick(entry.id, detail)}
							onpaintstart={(pointerType) => startPaint(entry.id, pointerType)}
						/>
					{/each}
				</div>
				<div class="mt-3 flex flex-wrap gap-2">
					<button type="button" class={btnSecondary} onclick={() => (pickerOpen = true)}>
						<Plus class="size-4" /> Add Pokémon
					</button>
					{#if ui.editMode && !selecting}
						<button
							type="button"
							class={btnSecondary}
							onclick={toggleSelecting}
							title="Click or drag across tiles to select"
						>
							Select tiles
						</button>
					{/if}
				</div>
			{:else}
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="text-xs text-slate-500 dark:text-slate-400">
						No Pokémon in this section yet.
					</p>
					<button type="button" class={btnSecondary} onclick={() => (pickerOpen = true)}>
						<Plus class="size-4" /> Add Pokémon
					</button>
				</div>
			{/if}
		</div>
	{/if}
</section>

{#if pickerOpen}
	<OakPokemonPicker
		{genId}
		sectionId={section.id}
		sectionName={section.name}
		onclose={() => (pickerOpen = false)}
	/>
{/if}

{#if renameOpen}
	<OakSectionForm
		section={section}
		onclose={() => (renameOpen = false)}
		onsubmit={(name) => {
			tracker.renameOakSection(genId, section.id, name);
			renameOpen = false;
		}}
	/>
{/if}
