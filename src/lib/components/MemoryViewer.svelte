<script lang="ts">
	import { ImageOff } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import type { Memory } from '#lib/types';
	import { formatDate } from '#lib/data/dates';
	import { formatBytes } from '#lib/data/io';
	import { loadImage } from '#lib/data/media';
	import Modal from './Modal.svelte';

	interface Props {
		memory: Memory;
		onclose: () => void;
	}

	let { memory, onclose }: Props = $props();

	let url = $state<string | null>(null);
	let status = $state<'loading' | 'ready' | 'missing'>('loading');

	onMount(() => {
		let cancelled = false;
		loadImage(memory.id)
			.then((blob) => {
				if (cancelled) return;
				if (blob) {
					url = URL.createObjectURL(blob);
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
			if (url) URL.revokeObjectURL(url);
		};
	});
</script>

<Modal open={true} title={memory.caption || 'Memory'} {onclose} width="max-w-4xl">
	<div class="space-y-3">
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
		<div
			class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400"
		>
			<span>{formatDate(memory.date)}</span>
			{#if memory.sizeBytes}<span>{formatBytes(memory.sizeBytes)}</span>{/if}
		</div>
	</div>
</Modal>
