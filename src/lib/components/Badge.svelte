<script lang="ts">
	interface Props {
		role?: string;
		language?: string;
	}

	let { role, language }: Props = $props();

	function roleTone(value: string): string {
		if (/oak/i.test(value))
			return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300';
		if (/nuzlocke/i.test(value))
			return 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300';
		if (/traditional|casual/i.test(value))
			return 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300';
		return 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300';
	}
</script>

{#if role}
	<span
		class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold {roleTone(
			role
		)}"
	>
		<span class="size-1.5 rounded-full bg-current opacity-70"></span>
		{role}
	</span>
{/if}
{#if language}
	<span
		class="inline-flex items-center rounded-full border border-slate-300 px-2 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 uppercase dark:border-slate-700 dark:text-slate-400"
	>
		{language}
	</span>
{/if}
