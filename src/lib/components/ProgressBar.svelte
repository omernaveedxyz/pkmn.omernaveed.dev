<script lang="ts">
	interface Props {
		percent: number;
		accent?: string;
		class?: string;
	}

	let { percent, accent, class: className = '' }: Props = $props();

	let clamped = $derived(Math.max(0, Math.min(100, percent)));
</script>

<div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 {className}">
	<div
		class="h-full rounded-full transition-all duration-300 {accent ? '' : 'bg-slate-900 dark:bg-slate-100'}"
		style="width: {clamped}%;{accent ? ` background-color: ${accent};` : ''}"
	></div>
</div>
