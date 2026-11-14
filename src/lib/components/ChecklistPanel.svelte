<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import type { ChecklistItem, Game } from '#lib/types';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { btnSecondary } from '#lib/ui/classes';
	import ChecklistRow from './ChecklistRow.svelte';
	import ItemForm from './ItemForm.svelte';

	interface Props {
		game: Game;
		genId: string;
		accent: string;
		editable: boolean;
	}

	let { game, genId, accent, editable }: Props = $props();

	interface Row {
		item: ChecklistItem;
		depth: number;
	}

	let rows = $derived(flatten(game.checklist, 0));

	function flatten(items: ChecklistItem[], depth: number): Row[] {
		return items.flatMap((item) => [
			{ item, depth },
			...flatten(item.children, depth + 1)
		]);
	}

	let dialog = $state<{
		open: boolean;
		mode: 'add' | 'edit';
		item?: ChecklistItem;
		parentItemId: string | null;
	}>({ open: false, mode: 'add', parentItemId: null });

	function openAdd(parentItemId: string | null) {
		dialog = { open: true, mode: 'add', parentItemId };
	}

	function openEdit(item: ChecklistItem) {
		dialog = { open: true, mode: 'edit', item, parentItemId: null };
	}

	async function remove(item: ChecklistItem) {
		const ok = await confirmDialog.ask({
			title: `Delete "${item.label}"?`,
			message:
				item.children.length > 0
					? 'Everything nested under it is deleted too, along with any auto changelog entries.'
					: 'Any auto changelog entries for it are removed as well.'
		});
		if (ok) tracker.deleteItem(genId, game.id, item.id);
	}

	function submit(values: { label: string; url?: string; note?: string }) {
		if (dialog.mode === 'edit' && dialog.item) {
			tracker.updateItem(genId, game.id, dialog.item.id, values);
		} else {
			tracker.addItem(genId, game.id, dialog.parentItemId, values);
		}
		dialog.open = false;
	}
</script>

<div class="space-y-1">
	{#each rows as row (row.item.id)}
		<ChecklistRow
			item={row.item}
			depth={row.depth}
			genId={genId}
			gameId={game.id}
			{accent}
			{editable}
			onedit={() => openEdit(row.item)}
			onaddchild={() => openAdd(row.item.id)}
			ondelete={() => remove(row.item)}
			onmove={(direction) => tracker.moveItem(genId, game.id, row.item.id, direction)}
		/>
	{:else}
		<p class="px-2 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
			No checklist items yet. {editable ? 'Add the first one below.' : 'Turn on edit mode to add some.'}
		</p>
	{/each}
</div>

{#if editable}
	<button type="button" class="{btnSecondary} mt-3" onclick={() => openAdd(null)}>
		<Plus class="size-4" /> Add item
	</button>
{/if}

{#if dialog.open}
	<ItemForm
		item={dialog.mode === 'edit' ? dialog.item : undefined}
		onclose={() => (dialog.open = false)}
		onsubmit={submit}
	/>
{/if}
