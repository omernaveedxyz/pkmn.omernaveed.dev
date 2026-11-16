<script lang="ts">
	import { Plus } from '@lucide/svelte';
	import { onDestroy } from 'svelte';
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
		parentId: string | null;
		/** Index of this row's last descendant in the flattened list. */
		lastIndex: number;
	}

	let rows = $derived.by(() => {
		const output: Row[] = [];
		const visit = (items: ChecklistItem[], depth: number, parentId: string | null) => {
			for (const item of items) {
				const row: Row = { item, depth, parentId, lastIndex: 0 };
				output.push(row);
				visit(item.children, depth + 1, item.id);
				row.lastIndex = output.length - 1;
			}
		};
		visit(game.checklist, 0, null);
		return output;
	});

	let rowsById = $derived(new Map(rows.map((row) => [row.item.id, row])));

	let draggingId = $state<string | null>(null);
	let dragMoved = $state(false);
	let dropId = $state<string | null>(null);
	let dropAfter = $state(false);
	let pointerId: number | null = null;
	let startY = 0;
	let lastX = 0;
	let lastY = 0;
	let scrollFrame: number | null = null;
	let scrollDirection = 0;

	/** Where the insertion line is drawn; `afterId` accounts for subtrees. */
	let dropPlan = $derived.by(() => {
		if (!dropId) return null;
		const target = rowsById.get(dropId);
		if (!target) return null;
		return {
			beforeId: dropAfter ? null : target.item.id,
			afterId: dropAfter ? rows[target.lastIndex].item.id : null,
			depth: target.depth
		};
	});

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

	// ------------------------------------------------- drag-and-drop reordering

	function beginDrag(event: PointerEvent, id: string) {
		if (!editable || event.button !== 0 || event.isPrimary === false) return;
		event.preventDefault();
		pointerId = event.pointerId;
		startY = event.clientY;
		lastX = event.clientX;
		lastY = event.clientY;
		draggingId = id;
		dragMoved = false;
		dropId = null;
		window.addEventListener('pointermove', onPointerMove, { passive: false });
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
		window.addEventListener('keydown', onKeyDown);
	}

	function onPointerMove(event: PointerEvent) {
		if (event.pointerId !== pointerId) return;
		lastX = event.clientX;
		lastY = event.clientY;
		if (!dragMoved) {
			if (Math.abs(event.clientY - startY) < 4) return;
			dragMoved = true;
		}
		event.preventDefault();
		updateDropTarget(event.clientX, event.clientY);
		updateAutoScroll(event.clientY);
	}

	function onPointerUp(event: PointerEvent) {
		if (event.pointerId !== pointerId) return;
		if (dragMoved && draggingId && dropId) {
			tracker.moveItemTo(
				genId,
				game.id,
				draggingId,
				dropId,
				dropAfter ? 'after' : 'before'
			);
		}
		stopDrag();
	}

	function onKeyDown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		stopDrag();
	}

	function updateDropTarget(x: number, y: number) {
		const dragged = draggingId ? rowsById.get(draggingId) : null;
		if (!dragged) return;

		const element = document.elementFromPoint(x, y);
		const rowElement =
			element instanceof Element ? element.closest<HTMLElement>('[data-checklist-row]') : null;
		const overId = rowElement?.dataset.checklistRow;
		if (!rowElement || !overId) {
			dropId = null;
			return;
		}
		const over = rowsById.get(overId);

		// Dropping is limited to siblings so the tree structure cannot change
		// accidentally; the up/down buttons still cover keyboard reordering.
		if (!over || overId === draggingId || over.parentId !== dragged.parentId) {
			dropId = null;
			return;
		}

		const rect = rowElement.getBoundingClientRect();
		const after = y > rect.top + rect.height / 2;
		if (isNoop(dragged, over, after)) {
			dropId = null;
			return;
		}

		dropId = overId;
		dropAfter = after;
	}

	function isNoop(dragged: Row, target: Row, after: boolean) {
		const siblings = rows.filter((row) => row.parentId === dragged.parentId);
		const from = siblings.findIndex((row) => row.item.id === dragged.item.id);
		const to = siblings.findIndex((row) => row.item.id === target.item.id);
		if (from === -1 || to === -1) return true;
		const insert = (to > from ? to - 1 : to) + (after ? 1 : 0);
		return insert === from;
	}

	function updateAutoScroll(y: number) {
		const margin = 88;
		scrollDirection = y < margin ? -1 : y > window.innerHeight - margin ? 1 : 0;
		if (scrollDirection !== 0 && scrollFrame === null) {
			scrollFrame = requestAnimationFrame(autoScrollStep);
		}
	}

	function autoScrollStep() {
		scrollFrame = null;
		if (!dragMoved || scrollDirection === 0) return;
		window.scrollBy(0, scrollDirection * 12);
		updateDropTarget(lastX, lastY);
		if (scrollDirection !== 0) scrollFrame = requestAnimationFrame(autoScrollStep);
	}

	function stopDrag() {
		draggingId = null;
		dragMoved = false;
		dropId = null;
		pointerId = null;
		scrollDirection = 0;
		if (scrollFrame !== null) {
			cancelAnimationFrame(scrollFrame);
			scrollFrame = null;
		}
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerUp);
		window.removeEventListener('keydown', onKeyDown);
	}

	onDestroy(stopDrag);
</script>

{#snippet insertLine(depth: number)}
	<div
		class="pointer-events-none relative h-0"
		style="margin-left: {depth * 1.35}rem"
		aria-hidden="true"
	>
		<div
			class="pointer-events-none absolute inset-x-1 -top-px h-0.5 rounded-full"
			style="background-color: {accent}"
		></div>
	</div>
{/snippet}

<div class="space-y-1 {draggingId ? 'select-none' : ''}">
	{#each rows as row (row.item.id)}
		{#if dropPlan?.beforeId === row.item.id}
			{@render insertLine(dropPlan.depth)}
		{/if}
		<ChecklistRow
			item={row.item}
			depth={row.depth}
			genId={genId}
			gameId={game.id}
			{accent}
			{editable}
			dragging={dragMoved && draggingId === row.item.id}
			ondragpointerdown={(event) => beginDrag(event, row.item.id)}
			onedit={() => openEdit(row.item)}
			onaddchild={() => openAdd(row.item.id)}
			ondelete={() => remove(row.item)}
			onmove={(direction) => tracker.moveItem(genId, game.id, row.item.id, direction)}
		/>
		{#if dropPlan?.afterId === row.item.id}
			{@render insertLine(dropPlan.depth)}
		{/if}
	{:else}
		<p class="px-2 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
			No checklist items yet. {editable ? 'Add the first one below.' : 'Turn on edit mode to add some.'}
		</p>
	{/each}
</div>

{#if editable}
	<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
		<button type="button" class="{btnSecondary}" onclick={() => openAdd(null)}>
			<Plus class="size-4" /> Add item
		</button>
		{#if rows.length > 1}
			<p class="text-[11px] text-slate-400 dark:text-slate-500">
				Drag the grip beside an item to reorder it within its level.
			</p>
		{/if}
	</div>
{/if}

{#if dialog.open}
	<ItemForm
		item={dialog.mode === 'edit' ? dialog.item : undefined}
		onclose={() => (dialog.open = false)}
		onsubmit={submit}
	/>
{/if}
