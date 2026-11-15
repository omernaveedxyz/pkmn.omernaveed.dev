<script lang="ts">
	import { ChevronDown, ChevronUp, ImageOff, Pencil, Trash2 } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import type { Memory } from '#lib/types';
	import { formatDate } from '#lib/data/dates';
	import { loadImage } from '#lib/data/media';
	import { iconButton } from '#lib/ui/classes';

	interface Props {
		memory: Memory;
		editable: boolean;
		onopen: () => void;
		onedit: () => void;
		ondelete: () => void;
		onmove: (direction: -1 | 1) => void;
	}

	let { memory, editable, onopen, onedit, ondelete, onmove }: Props = $props();

	let url = $state<string | null>(null);
	let status = $state<'loading' | 'ready' | 'missing'>('loading');

	onMount(() => {
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let attempts = 0;

		const attempt = () => {
			loadImage(memory.id)
				.then((blob) => {
					if (cancelled) return;
					if (blob) {
						url = URL.createObjectURL(blob);
						status = 'ready';
						return;
					}
					// A backup import may still be writing images to IndexedDB, so
					// retry briefly before declaring the image missing.
					attempts += 1;
					if (attempts < 5) {
						timer = setTimeout(attempt, 400);
					} else {
						status = 'missing';
					}
				})
				.catch(() => {
					if (!cancelled) status = 'missing';
				});
		};

		attempt();
		return () => {
			cancelled = true;
			if (timer) clearTimeout(timer);
			if (url) URL.revokeObjectURL(url);
		};
	});
</script>

<div
	class="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
>
	<button
		type="button"
		onclick={onopen}
		class="block w-full text-left"
		aria-label={memory.caption || 'Open memory'}
	>
		{#if url}
			<img src={url} alt={memory.caption} class="aspect-[4/3] w-full object-cover" loading="lazy" />
		{:else if status === 'loading'}
			<div class="aspect-[4/3] w-full animate-pulse bg-slate-200 dark:bg-slate-800"></div>
		{:else}
			<div
				class="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-600"
			>
				<ImageOff class="size-5" />
				<span class="text-[10px] font-medium">Image missing</span>
			</div>
		{/if}
	</button>

	<div
		class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent px-2 pt-6 pb-1.5"
	>
		<p class="truncate text-[11px] font-semibold text-white">
			{memory.caption || 'Untitled memory'}
		</p>
		<p class="text-[10px] text-white/75">{formatDate(memory.date)}</p>
	</div>

	{#if editable}
		<div
			class="absolute top-1.5 right-1.5 flex gap-0.5 rounded-md bg-white/90 p-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 dark:bg-slate-900/90"
		>
			<button type="button" class={iconButton} onclick={() => onmove(-1)} title="Move memory earlier">
				<ChevronUp class="size-3.5" />
			</button>
			<button type="button" class={iconButton} onclick={() => onmove(1)} title="Move memory later">
				<ChevronDown class="size-3.5" />
			</button>
			<button type="button" class={iconButton} onclick={onedit} title="Edit memory">
				<Pencil class="size-3.5" />
			</button>
			<button
				type="button"
				class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
				onclick={ondelete}
				title="Delete memory"
			>
				<Trash2 class="size-3.5" />
			</button>
		</div>
	{/if}
</div>
