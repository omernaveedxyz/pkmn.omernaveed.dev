<script lang="ts">
	import { BookOpen, Pencil, Save, X } from '@lucide/svelte';
	import { tracker } from '#lib/data/store.svelte';
	import { renderMarkdown } from '#lib/ui/markdown';
	import { btnPrimary, btnSecondary, card, input } from '#lib/ui/classes';
	import { toast } from '#lib/ui/toast.svelte';
	import { ui } from '#lib/ui/state.svelte';

	let editing = $state(false);
	let draft = $state('');

	function startEdit() {
		draft = tracker.data.rules;
		editing = true;
	}

	function save() {
		tracker.setRules(draft);
		editing = false;
		toast.push('Challenge rules saved.');
	}
</script>

<svelte:head>
	<title>About the Challenge — 100% Pokémon</title>
</svelte:head>

<div class="mx-auto max-w-3xl space-y-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<p class="text-xs font-bold tracking-[0.2em] text-slate-500 uppercase dark:text-slate-400">
				The personal ruleset
			</p>
			<h1 class="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">About the challenge</h1>
			<p class="mt-1 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
				Your definition of 100%: game scope, the Pokémon Oak Co-Op rules, cheat and glitch policy,
				hardware and transfer logistics. This text lives in your browser with the rest of your data.
			</p>
		</div>
		{#if !editing}
			<button type="button" class={btnSecondary} onclick={startEdit}>
				<Pencil class="size-4" /> {tracker.data.rules ? 'Edit rules' : 'Write your rules'}
			</button>
		{/if}
	</div>

	{#if editing}
		<div class="{card} p-4 sm:p-6">
			<label class="text-xs font-semibold text-slate-600 dark:text-slate-400" for="rules-editor">
				Rules (markdown supported)
			</label>
			<textarea
				id="rules-editor"
				class="{input} mt-2 min-h-96 font-mono text-base leading-relaxed sm:text-[13px]"
				bind:value={draft}
				placeholder={'# Defining the challenge\n\nWhat does 100% mean for you?\n\n## Game scope\n- …\n\n## Cheats and glitches\n- …'}
			></textarea>
			<div class="mt-3 flex justify-end gap-2">
				<button type="button" class={btnSecondary} onclick={() => (editing = false)}>
					<X class="size-4" /> Cancel
				</button>
				<button type="button" class={btnPrimary} onclick={save}>
					<Save class="size-4" /> Save rules
				</button>
			</div>
		</div>
	{:else if tracker.data.rules}
		<div class="{card} p-5 sm:p-8">
			<div class="prose prose-slate prose-sm max-w-none dark:prose-invert sm:prose-base">
				{@html renderMarkdown(tracker.data.rules)}
			</div>
		</div>
	{:else}
		<div class="{card} p-8 text-center">
			<BookOpen class="mx-auto size-8 text-slate-400 dark:text-slate-500" />
			<h2 class="mt-3 text-base font-bold">No rules written yet</h2>
			<p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
				Write down what counts as 100% for you — scope, Oak Co-Op rules, when cheating or glitching is
				allowed, and your hardware and transfer logistics. It is saved in this browser as part of your
				backup.
			</p>
			<button type="button" class="{btnPrimary} mt-4" onclick={startEdit}>
				<Pencil class="size-4" /> Write your rules
			</button>
		</div>
	{/if}

	<div class="grid gap-4 sm:grid-cols-2">
		<div class="{card} p-4">
			<h2 class="text-sm font-bold">Where things live</h2>
			<ul class="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
				<li><span class="font-semibold text-slate-800 dark:text-slate-200">Generation pages</span> hold hardware, per-generation notes and the game list.</li>
				<li><span class="font-semibold text-slate-800 dark:text-slate-200">Game pages</span> hold the checklist, playtime milestones and references.</li>
				<li><span class="font-semibold text-slate-800 dark:text-slate-200">Changelog</span> records when items were completed.</li>
			</ul>
		</div>
		<div class="{card} p-4">
			<h2 class="text-sm font-bold">Your data, your devices</h2>
			<p class="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
				Progress is stored in this browser first. No account is required. Optional sync keeps an
				end-to-end-encrypted copy in Cloudflare for your approved devices. Keep a backup with
				<button type="button" class="font-semibold underline" onclick={() => ui.openSettings()}>Settings → Export</button>.
			</p>
		</div>
	</div>
</div>
