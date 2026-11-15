<script lang="ts">
	import { ChevronLeft, ChevronRight, ImageOff } from '@lucide/svelte';
	import { onDestroy } from 'svelte';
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
	let currentUrl: string | null = null;

	let index = $derived(memories.findIndex((candidate) => candidate.id === memory.id));
	let canNavigate = $derived(memories.length > 1 && index >= 0);
	let canPrevious = $derived(canNavigate && index > 0);
	let canNext = $derived(canNavigate && index < memories.length - 1);

	$effect(() => {
		const id = memory.id;
		let cancelled = false;

		async function load() {
			const blob = await loadImage(id);
			if (cancelled) return;

			if (!blob) {
				const previous = currentUrl;
				currentUrl = null;
				url = null;
				status = 'missing';
				if (previous) URL.revokeObjectURL(previous);
				return;
			}

			const nextUrl = URL.createObjectURL(blob);
			const image = new Image();
			image.src = nextUrl;
			try {
				// Decode before swapping so the old image stays visible (no blank flash).
				await image.decode();
			} catch {
				/* decode is best-effort */
			}
			if (cancelled) {
				URL.revokeObjectURL(nextUrl);
				return;
			}

			const previous = currentUrl;
			currentUrl = nextUrl;
			url = nextUrl;
			status = 'ready';
			if (previous) URL.revokeObjectURL(previous);
		}

		load().catch(() => {
			if (cancelled) return;
			const previous = currentUrl;
			currentUrl = null;
			url = null;
			status = 'missing';
			if (previous) URL.revokeObjectURL(previous);
		});

		return () => {
			cancelled = true;
		};
	});

	onDestroy(() => {
		if (currentUrl) URL.revokeObjectURL(currentUrl);
	});

	function navigate(direction: -1 | 1) {
		const nextIndex = index + direction;
		if (nextIndex < 0 || nextIndex >= memories.length) return;
		const next = memories[nextIndex];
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
					disabled={!canPrevious}
					class="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-slate-950/55 p-2 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-slate-950/80 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-slate-950/55"
					aria-label="Previous memory"
					title="Previous memory"
				>
					<ChevronLeft class="size-5" />
				</button>
				<button
					type="button"
					onclick={() => navigate(1)}
					disabled={!canNext}
					class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-slate-950/55 p-2 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-slate-950/80 disabled:cursor-not-allowed disabled:opacity-25 disabled:hover:bg-slate-950/55"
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
