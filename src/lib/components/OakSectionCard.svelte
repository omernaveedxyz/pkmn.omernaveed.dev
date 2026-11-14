<script lang="ts">
	import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import type { Game, OakSection } from '#lib/types';
	import { oakPercent, oakSectionCounts } from '#lib/data/oak';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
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
		focusGameId?: string;
	}

	let { section, genId, games, accent, focusGameId }: Props = $props();

	let collapsed = $state(false);
	let pickerOpen = $state(false);
	let renameOpen = $state(false);

	let counts = $derived(oakSectionCounts(section));
	let percent = $derived(oakPercent(counts));
	let complete = $derived(counts.total > 0 && counts.caught === counts.total);
	let focusGameLabel = $derived(games.find((game) => game.id === focusGameId)?.title);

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
			<ProgressBar percent={percent} {accent} class="hidden w-24 md:block" />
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
				<div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8">
					{#each section.entries as entry (entry.id)}
						<OakTile {genId} sectionId={section.id} {entry} {games} editable={ui.editMode} />
					{/each}
				</div>
				<button type="button" class="{btnSecondary} mt-3" onclick={() => (pickerOpen = true)}>
					<Plus class="size-4" /> Add Pokémon
				</button>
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
		{focusGameId}
		{focusGameLabel}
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
