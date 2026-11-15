<script lang="ts">
	import { ChevronLeft, ChevronRight, ImageOff } from '@lucide/svelte';
	import type { Memory } from '#lib/types';
	import { formatDate } from '#lib/data/dates';
	import { formatBytes } from '#lib/data/io';
	import { loadImage } from '#lib/data/media';
	import Modal from './Modal.svelte';

	interface Props {
		memory: Memory;
		/** All memories in display order, for arrow navigation. */
		memories: Memory[];
		onnavigate: (memory: Memory) => void;
		onclose: () => void;
	}

	let { memory, memories, onnavigate, onclose }: Props = $props();

	let url = $state<string | null>(null);
	let status = $state<'loading' | 'ready' | 'missing'>('loading');

	let index = $derived(memories.findIndex((candidate) => candidate.id === memory.id));
	let canNavigate = $derived(memories.length > 1 && index >= 0);

	$effect(() => {
		const id = memory.id;
		let cancelled = false;
		let created: string | null = null;

		status = 'loading';
		url = null;
		loadImage(id)
			.then((blob) => {
				if (cancelled) return;
				if (blob) {
					created = URL.createObjectURL(blob);
					url = created;
					status = 'ready';
				} else {
					status = 'missing';
				}
			})
			.catch(() => {
				if (!cancelled) status = 'missing';
			});

		return () => {
			cancelled = true;
			if (created) URL.revokeObjectURL(created);
		};
	});

	function navigate(direction: -1 | 1) {
		if (!canNavigate) return;
		const next = memories[(index + direction + memories.length) % memories.length];
		if (next) onnavigate(next);
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target;
		if (
			target instanceof HTMLElement &&
			(target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
		) {
			return;
		}
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			navigate(-1);
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			navigate(1);
		}
	}
</script>

<svelte:window onkeydown={onkeydown} />

<Modal open={true} title={memory.caption || 'Memory'} {onclose} width="max-w-4xl">
	<div class="space-y-3">
		<div class="relative">
			{#if url}
				<img
					src={url}
					alt={memory.caption}
					class="mx-auto max-h-[70vh] w-auto max-w-full rounded-xl bg-slate-100 object-contain dark:bg-slate-950"
				/>
			{:else if status === 'loading'}
				<div class="h-64 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"></div>
			{:else}
				<div
					class="flex h-64 flex-col items-center justify-center gap-2 rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-950 dark:text-slate-600"
				>
					<ImageOff class="size-8" />
					<p class="text-sm">This image is missing from this browser.</p>
				</div>
			{/if}

			{#if canNavigate}
				<button
					type="button"
					onclick={() => navigate(-1)}
					class="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-slate-950/55 p-2 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-slate-950/80"
					aria-label="Previous memory"
					title="Previous memory"
				>
					<ChevronLeft class="size-5" />
				</button>
				<button
					type="button"
					onclick={() => navigate(1)}
					class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-slate-950/55 p-2 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-slate-950/80"
					aria-label="Next memory"
					title="Next memory"
				>
					<ChevronRight class="size-5" />
				</button>
			{/if}
		</div>

		<div
			class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400"
		>
			<span>{formatDate(memory.date)}</span>
			<span class="flex items-center gap-3">
				{#if canNavigate}
					<span class="tabular-nums">{index + 1} / {memories.length}</span>
					<span class="hidden sm:inline">← → to browse</span>
				{/if}
				{#if memory.sizeBytes}<span>{formatBytes(memory.sizeBytes)}</span>{/if}
			</span>
		</div>
	</div>
</Modal>
