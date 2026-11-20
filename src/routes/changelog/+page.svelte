<script lang="ts">
	import { ExternalLink, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import ChangelogEntryForm from '#lib/components/ChangelogEntryForm.svelte';
	import { formatDate, todayISO } from '#lib/data/dates';
	import { tracker } from '#lib/data/store.svelte';
	import { btnPrimary, card, iconButton, input, label as labelClass } from '#lib/ui/classes';
	import { ui } from '#lib/ui/state.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import type { ChangelogEntry } from '#lib/types';

	let newDate = $state(todayISO());
	let newText = $state('');
	let editing = $state<ChangelogEntry | null>(null);

	interface Group {
		date: string;
		entries: ChangelogEntry[];
	}

	let groups = $derived.by(() => {
		const sorted = [...tracker.data.changelog].sort((a, b) => b.date.localeCompare(a.date));
		const map = new Map<string, ChangelogEntry[]>();
		for (const entry of sorted) {
			const list = map.get(entry.date);
			if (list) list.push(entry);
			else map.set(entry.date, [entry]);
		}
		return [...map.entries()].map<Group>(([date, entries]) => ({ date, entries }));
	});

	function addEntry(event: SubmitEvent) {
		event.preventDefault();
		const entry = tracker.addEntry(newText, newDate);
		if (!entry) {
			toast.push('Write something first.', 'error');
			return;
		}
		newText = '';
		toast.push('Changelog entry added.');
	}

	function linkFor(entry: ChangelogEntry): string | null {
		if ((entry.oakSectionId || entry.unownSectionId) && entry.generationId) {
			const generation = tracker.getGeneration(entry.generationId);
			if (generation) {
				if (entry.unownSectionId) {
					return `/gen/${generation.id}/oak?tab=unown#unown-${entry.unownSectionId}`;
				}
				return `/gen/${generation.id}/oak#oak-${entry.oakSectionId}`;
			}
		}
		if (!entry.gameId) return null;
		const located = tracker.locateGame(entry.gameId);
		if (!located) return null;
		const anchor = entry.itemId ? `#item-${entry.itemId}` : '';
		return `/gen/${located.generation.id}/${located.game.id}${anchor}`;
	}

	async function removeEntry(entry: ChangelogEntry) {
		const ok = await confirmDialog.ask({
			title: 'Delete this entry?',
			message: entry.text
		});
		if (ok) tracker.deleteEntry(entry.id);
	}
</script>

<svelte:head>
	<title>Changelog — 100% Pokémon</title>
</svelte:head>

<div class="mx-auto max-w-3xl space-y-6">
	<div>
		<h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Changelog</h1>
		<p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
			The journal of when tasks are completed. Ticking an item adds an entry automatically; freeform
			entries are for everything else.
		</p>
	</div>

	<form class="{card} flex flex-col gap-3 p-4 sm:flex-row sm:items-end" onsubmit={addEntry}>
		<div class="sm:w-44">
			<label class={labelClass} for="new-date">Date</label>
			<input id="new-date" type="date" class="{input} mt-1" bind:value={newDate} />
		</div>
		<div class="flex-1">
			<label class={labelClass} for="new-text">What happened?</label>
			<input
				id="new-text"
				class="{input} mt-1"
				bind:value={newText}
				placeholder="e.g. Completed badge 3 in Pokémon Yellow"
			/>
		</div>
		<button type="submit" class={btnPrimary}>
			<Plus class="size-4" /> Add entry
		</button>
	</form>

	{#if groups.length === 0}
		<div class="{card} p-8 text-center">
			<p class="text-sm text-slate-600 dark:text-slate-400">
				No entries yet. Ticking off a checklist item starts the journal.
			</p>
		</div>
	{:else}
		<div class="space-y-6">
			{#each groups as group (group.date)}
				<section>
					<h2 class="mb-2 text-xs font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
						{formatDate(group.date)}
					</h2>
					<div class="{card} divide-y divide-slate-100 p-1.5 dark:divide-slate-800">
						{#each group.entries as entry (entry.id)}
							{@const href = linkFor(entry)}
							<div class="flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
								<div class="min-w-0 flex-1">
									<p class="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
										{entry.text}
									</p>
									<div class="mt-1 flex flex-wrap items-center gap-2">
										{#if entry.auto}
											<span
												class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400"
												>auto</span
											>
										{/if}
										{#if href}
											<a
												href={href}
												class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
											>
												Open item <ExternalLink class="size-3" />
											</a>
										{/if}
									</div>
								</div>
								{#if ui.editMode}
									<div class="flex shrink-0 items-center gap-0.5">
										<button
											type="button"
											class={iconButton}
											title="Edit entry"
											onclick={() => (editing = entry)}
										>
											<Pencil class="size-3.5" />
										</button>
										<button
											type="button"
											class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
											title="Delete entry"
											onclick={() => removeEntry(entry)}
										>
											<Trash2 class="size-3.5" />
										</button>
									</div>
								{/if}
							</div>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</div>

{#if editing}
	<ChangelogEntryForm
		entry={editing}
		onclose={() => (editing = null)}
		onsubmit={(values) => {
			if (editing) tracker.updateEntry(editing.id, values);
			editing = null;
		}}
	/>
{/if}
