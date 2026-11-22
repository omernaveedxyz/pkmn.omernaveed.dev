<script lang="ts">
	import { ArrowUp, Check, ExternalLink, Trash2 } from '@lucide/svelte';
	import type { Game, OakEntry } from '#lib/types';
	import { spriteUrl } from '#lib/data/pokedex';
	import { serebiiPokedexUrl, shortGameLabel, sortGamesByLabel } from '#lib/data/oak';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { iconButton } from '#lib/ui/classes';
	import OakGamePicker from './OakGamePicker.svelte';
	import pokeball from '#lib/assets/favicon.svg';

	interface Props {
		genId: string;
		sectionId: string;
		entry: OakEntry;
		games: Game[];
		generationNumber: number;
		editable: boolean;
		selecting?: boolean;
		selected?: boolean;
		onselect?: (detail: number) => void;
		onpaintstart?: (pointerType: string) => void;
	}

	let {
		genId,
		sectionId,
		entry,
		games,
		generationNumber,
		editable,
		selecting = false,
		selected = false,
		onselect,
		onpaintstart
	}: Props = $props();

	let status = $derived(entry.status);
	let serebiiHref = $derived(serebiiPokedexUrl(entry.dex, generationNumber));
	let gamesOpen = $state(false);
	let entryGames = $derived(
		sortGamesByLabel(
			(entry.gameIds ?? [])
				.map((id) => games.find((candidate) => candidate.id === id))
				.filter((candidate): candidate is Game => Boolean(candidate))
		)
	);
	let gamesLabel = $derived(entryGames.map((game) => shortGameLabel(game.title)).join(' + '));
	let gamesTitle = $derived(
		entryGames.length > 0 ? entryGames.map((game) => game.title).join(', ') : 'Any game'
	);

	function handleClick(event: MouseEvent) {
		if (selecting) {
			onselect?.(event.detail);
			return;
		}
		cycleStatus();
	}

	function cycleStatus() {
		tracker.setOakEntryStatus(genId, sectionId, entry.id, status === 'caught' ? 'todo' : 'caught');
	}

	function toggleEvolve() {
		tracker.setOakEntryStatus(genId, sectionId, entry.id, status === 'evolve' ? 'todo' : 'evolve');
	}

	async function removeEntry() {
		const ok = await confirmDialog.ask({
			title: `Remove ${entry.name}?`,
			message: 'The Pokémon is removed from this section.'
		});
		if (ok) tracker.deleteOakEntry(genId, sectionId, entry.id);
	}

	function onSpriteError(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = pokeball;
	}
</script>

<div class="group relative" data-oak-entry={entry.id}>
	<button
		type="button"
		onclick={handleClick}
		onpointerdown={(event) => {
			if (!selecting || event.button !== 0) return;
			onpaintstart?.(event.pointerType);
		}}
		aria-label={selecting
			? selected
				? `Deselect ${entry.name}`
				: `Select ${entry.name}`
			: entry.name}
		aria-pressed={selecting ? selected : status === 'caught'}
		data-status={status}
		data-selected={selected}
		class="relative flex w-full flex-col items-center gap-1 rounded-xl border p-2 pt-3 transition-colors {selected
			? 'border-sky-400 ring-2 ring-sky-400/60'
			: status === 'caught'
				? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10'
				: status === 'evolve'
					? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/10'
					: 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'} {selecting
			? 'cursor-crosshair'
			: ''}"
	>
		<img
			src={entry.dex > 0 ? spriteUrl(entry.dex) : pokeball}
			alt=""
			draggable="false"
			class="pointer-events-none size-16 object-contain [image-rendering:pixelated]"
			loading="lazy"
			onerror={onSpriteError}
		/>
		<span
			class="w-full truncate text-center text-[11px] leading-snug font-medium {status === 'caught'
				? 'text-slate-500 dark:text-slate-400'
				: 'text-slate-800 dark:text-slate-100'}"
		>
			{entry.name}
		</span>

		{#if status === 'caught'}
			<span
				class="absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm"
			>
				<Check class="size-3.5" strokeWidth={3.5} />
			</span>
		{:else if status === 'evolve'}
			<span
				class="absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-amber-500 text-white shadow-sm"
				title="Waiting to evolve"
			>
				<ArrowUp class="size-3.5" strokeWidth={3.5} />
			</span>
		{/if}
	</button>

	{#if editable && !selecting}
		<button
			type="button"
			onclick={() => (gamesOpen = true)}
			class="absolute top-1 right-1 max-w-24 truncate rounded-full border border-slate-200 bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-slate-600 transition-colors hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:text-slate-100"
			title="Games: {gamesTitle} — click to edit"
		>
			{gamesLabel || 'ANY'}
		</button>
	{:else if gamesLabel}
		<span
			class="absolute top-1 right-1 max-w-24 truncate rounded-full border border-slate-200 bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-slate-600 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300"
			title={gamesTitle}
		>
			{gamesLabel}
		</span>
	{/if}

	{#if selecting}
		<div
			class="absolute top-1 left-1 flex size-5 items-center justify-center rounded-full border-2 {selected
				? 'border-sky-500 bg-sky-500 text-white'
				: 'border-slate-300 bg-white/90 dark:border-slate-600 dark:bg-slate-900/90'}"
		>
			{#if selected}<Check class="size-3" strokeWidth={3.5} />{/if}
		</div>
	{:else}
		<div
			class="absolute top-1 left-1 flex gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100"
		>
			<button
				type="button"
				class="{iconButton} bg-white/90 {status === 'evolve'
					? '!text-amber-600 dark:!text-amber-400'
					: ''} dark:bg-slate-900/90"
				onclick={toggleEvolve}
				title="Toggle needs-evolution"
				aria-label="Toggle needs-evolution"
			>
				<ArrowUp class="size-3.5" />
			</button>
			{#if serebiiHref}
				<a
					href={serebiiHref}
					target="_blank"
					rel="noreferrer"
					class="{iconButton} bg-white/90 hover:!text-sky-600 dark:bg-slate-900/90 dark:hover:!text-sky-400"
					title="Open {entry.name} on Serebii"
					aria-label={`Open ${entry.name} on Serebii`}
				>
					<ExternalLink class="size-3.5" />
				</a>
			{/if}
			{#if editable}
				<button
					type="button"
					class="{iconButton} bg-white/90 hover:!text-rose-600 dark:bg-slate-900/90 dark:hover:!text-rose-400"
					onclick={removeEntry}
					title="Remove from section"
					aria-label="Remove from section"
				>
					<Trash2 class="size-3.5" />
				</button>
			{/if}
		</div>
	{/if}
</div>

{#if gamesOpen}
	<OakGamePicker {genId} {sectionId} {entry} {games} onclose={() => (gamesOpen = false)} />
{/if}
