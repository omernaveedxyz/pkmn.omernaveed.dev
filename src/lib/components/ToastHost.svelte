<script lang="ts">
	import { CheckCircle2, Info, X, XCircle } from '@lucide/svelte';
	import { fly } from 'svelte/transition';
	import { toast } from '#lib/ui/toast.svelte';
</script>

<div
	class="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6"
>
	{#each toast.toasts as item (item.id)}
		<div
			class="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg backdrop-blur-sm {item.tone ===
			'error'
				? 'border-rose-200 bg-rose-50/95 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/90 dark:text-rose-100'
				: item.tone === 'info'
					? 'border-sky-200 bg-sky-50/95 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/90 dark:text-sky-100'
					: 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/90 dark:text-emerald-100'}"
			transition:fly={{ y: 12, duration: 150 }}
		>
			{#if item.tone === 'error'}
				<XCircle class="mt-0.5 size-4 shrink-0" />
			{:else if item.tone === 'info'}
				<Info class="mt-0.5 size-4 shrink-0" />
			{:else}
				<CheckCircle2 class="mt-0.5 size-4 shrink-0" />
			{/if}
			<p class="flex-1 text-sm leading-snug">{item.text}</p>
			<button
				type="button"
				class="rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
				onclick={() => toast.dismiss(item.id)}
				aria-label="Dismiss"
			>
				<X class="size-3.5" />
			</button>
		</div>
	{/each}
</div>
