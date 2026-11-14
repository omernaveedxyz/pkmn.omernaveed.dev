<script lang="ts">
	import { X } from '@lucide/svelte';
	import { fade, fly } from 'svelte/transition';
	import type { Snippet } from 'svelte';

	interface Props {
		open: boolean;
		title: string;
		onclose: () => void;
		children: Snippet;
		footer?: Snippet;
		width?: string;
	}

	let { open, title, onclose, children, footer, width = 'max-w-lg' }: Props = $props();

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) onclose();
	}
</script>

<svelte:window onkeydown={onkeydown} />

{#if open}
	<div class="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
		<button
			type="button"
			class="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
			aria-label="Close dialog"
			onclick={onclose}
			in:fade={{ duration: 120 }}
		></button>
		<div
			class="relative z-10 flex max-h-[90dvh] w-full {width} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
			role="dialog"
			aria-modal="true"
			aria-label={title}
			in:fly={{ y: 12, duration: 150 }}
		>
			<header
				class="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800"
			>
				<h2 class="text-base font-bold tracking-tight">{title}</h2>
				<button
					type="button"
					onclick={onclose}
					class="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
					aria-label="Close"
				>
					<X class="size-4" />
				</button>
			</header>
			<div class="overflow-y-auto px-5 py-4">
				{@render children()}
			</div>
			{#if footer}
				<footer
					class="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800"
				>
					{@render footer()}
				</footer>
			{/if}
		</div>
	</div>
{/if}
