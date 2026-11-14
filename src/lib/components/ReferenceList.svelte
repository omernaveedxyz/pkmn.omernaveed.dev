<script lang="ts">
	import {
		BookOpen,
		ChevronDown,
		ChevronUp,
		ExternalLink,
		FileText,
		Globe2,
		Pencil,
		Play,
		Plus,
		Trash2
	} from '@lucide/svelte';
	import type { Reference } from '#lib/types';
	import { btnSecondary, iconButton } from '#lib/ui/classes';

	interface Props {
		references: Reference[];
		editable?: boolean;
		onadd?: () => void;
		onedit?: (reference: Reference) => void;
		ondelete?: (reference: Reference) => void;
		onmove?: (reference: Reference, direction: -1 | 1) => void;
	}

	let { references, editable = false, onadd, onedit, ondelete, onmove }: Props = $props();

	function meta(url: string) {
		if (/drive\.google\.com|docs\.google\.com/i.test(url)) return { Icon: FileText, host: 'Google Drive' };
		if (/archive\.org/i.test(url)) return { Icon: BookOpen, host: 'archive.org' };
		if (/youtube\.com|youtu\.be/i.test(url)) return { Icon: Play, host: 'YouTube' };
		try {
			return { Icon: Globe2, host: new URL(url).hostname.replace(/^www\./, '') };
		} catch {
			return { Icon: Globe2, host: 'Link' };
		}
	}
</script>

<div class="space-y-1.5">
	{#each references as reference (reference.id)}
		{@const info = meta(reference.url)}
		<div
			class="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
		>
			<info.Icon class="size-4 shrink-0 text-slate-400 dark:text-slate-500" />
			<div class="min-w-0 flex-1">
				{#if reference.url}
					<a
						href={reference.url}
						target="_blank"
						rel="noreferrer"
						class="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 underline-offset-2 hover:underline dark:text-slate-200"
					>
						{reference.label}
						<ExternalLink class="size-3 text-slate-400" />
					</a>
				{:else}
					<span class="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
						{reference.label}
						<span
							class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
							>Link needed</span
						>
					</span>
				{/if}
				{#if reference.note}
					<p class="text-xs text-slate-500 dark:text-slate-400">{reference.note}</p>
				{:else if reference.url}
					<p class="text-[11px] text-slate-400 dark:text-slate-500">{info.host}</p>
				{/if}
			</div>
			{#if editable}
				<div class="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
					<button type="button" class={iconButton} onclick={() => onedit?.(reference)} title="Edit reference">
						<Pencil class="size-3.5" />
					</button>
					<button type="button" class={iconButton} onclick={() => onmove?.(reference, -1)} title="Move up">
						<ChevronUp class="size-3.5" />
					</button>
					<button type="button" class={iconButton} onclick={() => onmove?.(reference, 1)} title="Move down">
						<ChevronDown class="size-3.5" />
					</button>
					<button type="button" class={iconButton} onclick={() => ondelete?.(reference)} title="Delete reference">
						<Trash2 class="size-3.5" />
					</button>
				</div>
			{/if}
		</div>
	{:else}
		<p class="px-2 py-1 text-sm text-slate-500 dark:text-slate-400">No references yet.</p>
	{/each}

	{#if editable}
		<button type="button" class="{btnSecondary} mt-1 w-full sm:w-auto" onclick={onadd}>
			<Plus class="size-4" /> Add reference
		</button>
	{/if}
</div>
