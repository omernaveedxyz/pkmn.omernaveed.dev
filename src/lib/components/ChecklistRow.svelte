<script lang="ts">
	import {
		CalendarDays,
		Check,
		ChevronDown,
		ChevronUp,
		Clock,
		ExternalLink,
		GripVertical,
		Minus,
		Pencil,
		Plus,
		SkipForward,
		Trash2
	} from '@lucide/svelte';
	import type { ChecklistItem } from '#lib/types';
	import { displayState } from '#lib/data/completion';
	import { formatDate, formatPlaytime, parsePlaytime, todayISO } from '#lib/data/dates';
	import { tracker } from '#lib/data/store.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { iconButton } from '#lib/ui/classes';

	interface Props {
		item: ChecklistItem;
		depth: number;
		genId: string;
		gameId: string;
		accent: string;
		editable: boolean;
		onedit: () => void;
		onaddchild: () => void;
		ondelete: () => void;
		onmove: (direction: -1 | 1) => void;
		ondragpointerdown: (event: PointerEvent) => void;
		dragging: boolean;
	}

	let {
		item,
		depth,
		genId,
		gameId,
		accent,
		editable,
		onedit,
		onaddchild,
		ondelete,
		onmove,
		ondragpointerdown,
		dragging
	}: Props = $props();

	let status = $derived(displayState(item));
	let isLeaf = $derived(item.children.length === 0);
	let done = $derived(status === 'done');
	let mixed = $derived(status === 'mixed');
	let deferred = $derived(status === 'deferred');

	let editingTime = $state(false);
	let timeInput = $state('');
	let editingDate = $state(false);
	let dateInput = $state('');

	function toggle() {
		tracker.toggleItem(genId, gameId, item.id);
	}

	function toggleDefer() {
		tracker.setItemState(genId, gameId, item.id, status === 'deferred' ? 'todo' : 'deferred');
	}

	function startTime() {
		timeInput = formatPlaytime(item.playtimeAtCompletion ?? null) ?? '';
		editingTime = true;
	}

	function saveTime() {
		const parsed = parsePlaytime(timeInput);
		if (timeInput.trim() && parsed === null) {
			toast.push('Could not read that playtime. Try "12H 30M", "12:30" or "750".', 'error');
			return;
		}
		tracker.setItemPlaytime(genId, gameId, item.id, parsed);
		editingTime = false;
	}

	function startDateEdit() {
		dateInput = item.completedAt ?? todayISO();
		editingDate = true;
	}

	function onDateInput(event: Event) {
		dateInput = (event.currentTarget as HTMLInputElement).value;
		if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
			tracker.setItemCompletionDate(genId, gameId, item.id, dateInput);
			editingDate = false;
		}
	}
</script>

<div
	style="margin-left: {depth * 1.35}rem"
	id="item-{item.id}"
	data-checklist-row={item.id}
	class="scroll-mt-28 rounded-lg transition-opacity target:bg-amber-100/70 dark:target:bg-amber-500/10 {dragging
		? 'opacity-40'
		: ''}"
>
	<div
		class="group flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/50 {deferred
			? 'opacity-65'
			: ''}"
	>
		{#if editable}
			<button
				type="button"
				class="{iconButton} -ml-1.5 mt-0.5 shrink-0 cursor-grab touch-none active:cursor-grabbing"
				title="Drag or press ↑/↓ to reorder at this level"
				aria-label={`Drag to reorder ${item.label}`}
				onpointerdown={ondragpointerdown}
				onkeydown={(event) => {
					if (event.key === 'ArrowUp') {
						event.preventDefault();
						onmove(-1);
					} else if (event.key === 'ArrowDown') {
						event.preventDefault();
						onmove(1);
					}
				}}
			>
				<GripVertical class="size-3.5" />
			</button>
		{/if}

		<button
			type="button"
			onclick={toggle}
			class="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-2 transition-colors {done || mixed
				? 'border-transparent'
				: 'border-slate-300 dark:border-slate-600'}"
			style={done ? `background-color:${accent};` : mixed ? `border-color:${accent};` : ''}
			aria-label={done ? `Mark "${item.label}" as not done` : `Mark "${item.label}" as done`}
		>
			{#if done}
				<Check class="size-3 text-white" strokeWidth={3.5} />
			{:else if mixed}
				<Minus class="size-3" style="color:{accent}" strokeWidth={3.5} />
			{/if}
		</button>

		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span
					class="text-sm leading-snug {done
						? 'text-slate-500 dark:text-slate-400'
						: 'text-slate-800 dark:text-slate-100'} {isLeaf ? '' : 'font-semibold'}"
				>
					{item.label}
				</span>

				{#if item.url}
					<a
						href={item.url}
						target="_blank"
						rel="noreferrer"
						class="text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
						aria-label={`Open link for ${item.label}`}
					>
						<ExternalLink class="size-3.5" />
					</a>
				{/if}

				{#if deferred}
					<span
						class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
						>deferred</span
					>
				{/if}

				{#if done && isLeaf}
					{#if editingDate}
						<input
							type="date"
							class="rounded-md border border-slate-300 bg-white px-1 py-0.5 text-[11px] text-slate-700 outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
							bind:value={dateInput}
							oninput={onDateInput}
							onkeydown={(event) => {
								if (event.key === 'Escape') editingDate = false;
							}}
							autofocus
						/>
					{:else if item.completedAt}
						<button
							type="button"
							onclick={startDateEdit}
							class="rounded px-0.5 text-[10px] text-slate-400 transition-colors hover:text-slate-700 hover:underline dark:text-slate-500 dark:hover:text-slate-200"
							title="Edit completion date"
						>
							{formatDate(item.completedAt)}
						</button>
					{:else}
						<button
							type="button"
							onclick={startDateEdit}
							class="inline-flex items-center rounded p-0.5 text-slate-300 transition-all hover:text-slate-600 sm:opacity-0 sm:group-hover:opacity-100 dark:text-slate-600 dark:hover:text-slate-300"
							title="Set completion date"
							aria-label="Set completion date"
						>
							<CalendarDays class="size-3.5" />
						</button>
					{/if}
				{/if}

				{#if done && isLeaf}
					{#if editingTime}
						<span class="inline-flex items-center gap-1">
							<input
								class="w-24 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
								placeholder="12H 30M"
								bind:value={timeInput}
								onkeydown={(event) => {
									if (event.key === 'Enter') saveTime();
									if (event.key === 'Escape') editingTime = false;
								}}
								onblur={saveTime}
								autofocus
							/>
						</span>
					{:else if item.playtimeAtCompletion}
						<button
							type="button"
							onclick={startTime}
							class="inline-flex items-center gap-1 rounded-full border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
							title="Edit playtime for this milestone"
						>
							<Clock class="size-3" />
							{formatPlaytime(item.playtimeAtCompletion)}
						</button>
					{:else}
						<button
							type="button"
							onclick={startTime}
							class="inline-flex items-center rounded p-0.5 text-slate-300 transition-all hover:text-slate-600 sm:opacity-0 sm:group-hover:opacity-100 dark:text-slate-600 dark:hover:text-slate-300"
							title="Record playtime at this milestone"
							aria-label="Record playtime at this milestone"
						>
							<Clock class="size-3.5" />
						</button>
					{/if}
				{/if}
			</div>

			{#if item.note}
				<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{item.note}</p>
			{/if}
		</div>

		{#if editable}
			<div
				class="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100"
			>
				<button type="button" class={iconButton} onclick={onaddchild} title="Add nested item">
					<Plus class="size-3.5" />
				</button>
				<button
					type="button"
					class="{iconButton} {deferred ? 'text-amber-600 dark:text-amber-400' : ''}"
					onclick={toggleDefer}
					title={deferred ? 'Mark as not deferred' : 'Mark as deferred (intentionally skipped)'}
				>
					<SkipForward class="size-3.5" />
				</button>
				<button type="button" class={iconButton} onclick={onedit} title="Edit item">
					<Pencil class="size-3.5" />
				</button>
				<button type="button" class={iconButton} onclick={() => onmove(-1)} title="Move up">
					<ChevronUp class="size-3.5" />
				</button>
				<button type="button" class={iconButton} onclick={() => onmove(1)} title="Move down">
					<ChevronDown class="size-3.5" />
				</button>
				<button
					type="button"
					class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
					onclick={ondelete}
					title="Delete item"
				>
					<Trash2 class="size-3.5" />
				</button>
			</div>
		{/if}
	</div>
</div>
