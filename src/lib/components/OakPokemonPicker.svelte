<script lang="ts">
	import type { PokedexEntry } from '#lib/data/pokedex-types';
	import { resolvePokemon, searchPokedex, spriteUrl } from '#lib/data/pokedex';
	import { oakTrackedKeys } from '#lib/data/oak';
	import { tracker } from '#lib/data/store.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		genId: string;
		sectionId: string;
		sectionName: string;
		onclose: () => void;
	}

	let { genId, sectionId, sectionName, onclose }: Props = $props();

	let mode = $state<'search' | 'paste'>('search');
	let query = $state('');
	let pasteText = $state('');

	let oak = $derived(tracker.getGeneration(genId)?.oak);
	let trackedKeys = $derived(oak ? oakTrackedKeys(oak) : new Set<string>());

	let searchResults = $derived(searchPokedex(query, 36));

	type ParsedToken = { dex: number; name: string; custom: boolean; tracked: boolean };
	let parsedTokens = $derived.by(() => {
		const seen = new Set(trackedKeys);
		return pasteText
			.split(/[\n,]+/)
			.map((token) => token.trim())
			.filter(Boolean)
			.map((token) => {
				const found = resolvePokemon(token);
				const dex = found?.dex ?? 0;
				const name = found?.name ?? token;
				const key = dex > 0 ? `dex:${dex}` : `name:${name.trim().toLowerCase()}`;
				const tracked = seen.has(key);
				seen.add(key);
				return { dex, name, custom: !found, tracked };
			});
	});
	let addableTokens = $derived(parsedTokens.filter((token) => !token.tracked));
	let trackedCount = $derived(parsedTokens.length - addableTokens.length);
	let customCount = $derived(addableTokens.filter((token) => token.custom).length);

	function addOne(entry: PokedexEntry) {
		const result = tracker.addOakEntries(genId, sectionId, [
			{ dex: entry.dex, name: entry.name }
		]);
		if (result.added > 0) toast.push(`${entry.name} added.`);
		else toast.push(`${entry.name} is already in the tracker.`, 'info');
	}

	function addPasted() {
		if (addableTokens.length === 0) return;
		const result = tracker.addOakEntries(
			genId,
			sectionId,
			addableTokens.map((token) => ({ dex: token.dex, name: token.name }))
		);
		const summary = [`${result.added} added`];
		if (result.skipped > 0) summary.push(`${result.skipped} skipped`);
		toast.push(`${summary.join(', ')} to ${sectionName}.`);
		onclose();
	}
</script>

<Modal open={true} title="Add Pokémon to {sectionName}" {onclose} width="max-w-2xl">
	<div class="mb-3 flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
		<button
			type="button"
			class="flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors {mode === 'search'
				? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
				: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
			onclick={() => (mode = 'search')}
		>
			Search
		</button>
		<button
			type="button"
			class="flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors {mode === 'paste'
				? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
				: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
			onclick={() => (mode = 'paste')}
		>
			Paste list
		</button>
	</div>

	{#if mode === 'search'}
		<label class="sr-only" for="oak-search">Search Pokémon</label>
		<input
			id="oak-search"
			class={input}
			bind:value={query}
			placeholder="Search by name or dex number…"
			autofocus
		/>
		<div class="mt-3 grid max-h-80 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
			{#each searchResults as result (result.dex)}
				{@const isTracked = trackedKeys.has(`dex:${result.dex}`)}
				<button
					type="button"
					onclick={() => addOne(result)}
					disabled={isTracked}
					title={isTracked ? 'Already in the tracker' : undefined}
					class="flex items-center gap-2 rounded-lg border p-1.5 text-left transition-colors {isTracked
						? 'cursor-not-allowed border-slate-200 opacity-45 grayscale dark:border-slate-800'
						: 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'}"
				>
					<img
						src={spriteUrl(result.dex)}
						alt=""
						class="size-9 shrink-0 object-contain [image-rendering:pixelated]"
						loading="lazy"
					/>
					<span class="min-w-0 flex-1 truncate text-xs font-medium">{result.name}</span>
					{#if isTracked}
						<span class="pr-1 text-[10px] font-semibold text-slate-400">Added</span>
					{:else}
						<span class="pr-1 text-[10px] text-slate-400 tabular-nums">#{result.dex}</span>
					{/if}
				</button>
			{:else}
				<p class="col-span-full py-6 text-center text-sm text-slate-500 dark:text-slate-400">
					No matches.
				</p>
			{/each}
		</div>
		<p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
			Click a Pokémon to add it — the picker stays open for more. Pokémon already tracked in this
			generation are grayed out and can't be selected.
		</p>
	{:else}
		<label class={labelClass} for="oak-paste">Names or dex numbers — one per line or comma-separated</label>
		<textarea
			id="oak-paste"
			class="{input} mt-1 min-h-40 font-mono text-base sm:text-[13px]"
			bind:value={pasteText}
			placeholder={'Bulbasaur, Charmander, Squirtle\nPikachu\n25'}
		></textarea>
		<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
			{#if parsedTokens.length === 0}
				Paste the list for this section, straight from a guide.
			{:else}
				{addableTokens.length} to add
				{#if trackedCount > 0}
					· {trackedCount} already tracked
				{/if}
				{#if customCount > 0}
					· {customCount} custom name{customCount === 1 ? '' : 's'} (placeholder icon)
				{/if}
			{/if}
		</p>
	{/if}

	{#snippet footer()}
		{#if mode === 'paste'}
			<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
			<button
				type="button"
				class={btnPrimary}
				onclick={addPasted}
				disabled={addableTokens.length === 0}
			>
				{addableTokens.length === 0
					? 'Nothing to add'
					: `Add ${addableTokens.length === 1 ? '1 Pokémon' : `${addableTokens.length} Pokémon`}`}
			</button>
		{:else}
			<button type="button" class={btnPrimary} onclick={onclose}>Done</button>
		{/if}
	{/snippet}
</Modal>
