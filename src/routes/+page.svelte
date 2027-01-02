<script lang="ts">
	import {
		ArrowRight,
		History,
		Layers,
		ListChecks,
		Plus,
		Sparkles,
		Upload,
		ChevronDown,
		ChevronUp,
		Pencil,
		Trash2
	} from '@lucide/svelte';
	import GenerationForm from '#lib/components/GenerationForm.svelte';
	import PokeballProgress from '#lib/components/PokeballProgress.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import {
		generationCalendar,
		generationCounts,
		generationPlaytime,
		nextUp,
		overallCounts,
		percentOf,
		totalPlaytime
	} from '#lib/data/completion';
	import { formatDate, formatDateRange, formatPlaytime } from '#lib/data/dates';
	import { tracker } from '#lib/data/store.svelte';
	import { oakCounts, oakPercent } from '#lib/data/oak';
	import { readBackupFile } from '#lib/data/backup';
	import { genAccent } from '#lib/ui/accents';
	import { btnGhost, btnPrimary, btnSecondary, card, iconButton } from '#lib/ui/classes';
	import { importSummary } from '#lib/ui/import-summary';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';

	let genDialog = $state<{ open: boolean; editing?: string }>({ open: false });
	let importInput = $state<HTMLInputElement | null>(null);
	let importing = $state(false);

	let generations = $derived(tracker.generationsSorted());
	let counts = $derived(overallCounts(tracker.data));
	let percent = $derived(percentOf(counts));
	let playtime = $derived(totalPlaytime(tracker.data));
	let gamesCount = $derived(
		tracker.data.generations.reduce((sum, generation) => sum + generation.games.length, 0)
	);
	let upcoming = $derived(nextUp(tracker.data));
	let recent = $derived(
		[...tracker.data.changelog].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
	);

	let loadingExample = $state(false);

	async function loadExample() {
		if (loadingExample) return;
		loadingExample = true;
		try {
			await tracker.loadExample();
			toast.push('Example journey loaded — delete its generations when you are ready.');
		} finally {
			loadingExample = false;
		}
	}

	async function importBackup(event: Event) {
		const inputEl = event.currentTarget as HTMLInputElement;
		const file = inputEl.files?.[0];
		if (!file) return;
		importing = true;
		try {
			const contents = await readBackupFile(file);
			const result = await tracker.importBackupJSON(contents.dataJson, contents.media);
			if (!result.ok) {
				toast.push(result.error ?? 'Import failed.', 'error');
				return;
			}
			toast.push(
				importSummary(result, false),
				result.mediaError ? 'error' : result.volatileImages ? 'info' : 'success',
				result.volatileImages ? 12000 : undefined
			);
		} catch {
			toast.push('Could not read that file.', 'error');
		} finally {
			importing = false;
			inputEl.value = '';
		}
	}

	async function removeGeneration(id: string, name: string) {
		const ok = await confirmDialog.ask({
			title: `Delete ${name}?`,
			message: 'All games, checklists and references in it are removed. Changelog history is kept.'
		});
		if (ok) tracker.deleteGeneration(id);
	}
</script>

<svelte:head>
	<title>Dashboard — 100% Pokémon</title>
</svelte:head>

{#if !tracker.loaded}
	<div class="animate-pulse space-y-4">
		<div class="h-8 w-64 rounded-lg bg-slate-200 dark:bg-slate-800"></div>
		<div class="h-40 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<div class="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
			<div class="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
			<div class="h-36 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60"></div>
		</div>
	</div>
{:else if generations.length === 0}
	<!-- ------------------------------------------------ first visit / onboarding -->
	<div class="mx-auto max-w-3xl">
		<div class="text-center">
			<p class="text-xs font-bold tracking-[0.2em] text-slate-500 uppercase dark:text-slate-400">
				The 100% checklist, finally in one place
			</p>
			<h1 class="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
				Start your Pokémon journey
			</h1>
			<p class="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
				Track every generation, game, glitch, Nuzlocke and living-dex milestone in one place. Everything
				you enter is stored <span class="font-semibold text-slate-800 dark:text-slate-200">only in this browser</span>
				— nothing is uploaded or shared.
			</p>
		</div>

		<div class="mt-8 grid gap-3 sm:grid-cols-3">
			{#each [
				{ icon: Layers, title: '1. Create a generation', body: 'Group the games you are playing in release order.' },
				{ icon: ListChecks, title: '2. Add games & checklists', body: 'Give each game its designation and nest checklist items however deep you need.' },
				{ icon: History, title: '3. Tick items off', body: 'Completed items are added to the changelog automatically, with playtime milestones.' }
			] as step}
				<div class="{card} p-4">
					<step.icon class="size-5 text-slate-500 dark:text-slate-400" />
					<h2 class="mt-2 text-sm font-bold">{step.title}</h2>
					<p class="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{step.body}</p>
				</div>
			{/each}
		</div>

		<div class="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
			<button type="button" class={btnPrimary} onclick={() => (genDialog = { open: true })}>
				<Plus class="size-4" /> Create your first generation
			</button>
			<button type="button" class={btnSecondary} disabled={loadingExample} onclick={loadExample}>
				<Sparkles class="size-4" /> Load example template
			</button>
			<button type="button" class={btnSecondary} onclick={() => importInput?.click()}>
				<Upload class="size-4" /> Import backup
			</button>
			<input
				bind:this={importInput}
				type="file"
				accept=".zip,application/zip,.json,application/json"
				class="hidden"
				onchange={importBackup}
			/>
		</div>

		<p class="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
			Already tracking elsewhere? Export from your other browser and import the backup here.
		</p>
	</div>
{:else}
	<!-- ------------------------------------------------------------- dashboard -->
	<div class="space-y-6">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div>
				<h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Your journey</h1>
				<p class="mt-1 text-sm text-slate-600 dark:text-slate-400">
					{generations.length} generation{generations.length === 1 ? '' : 's'} · {gamesCount} game{gamesCount === 1 ? '' : 's'}
					· {counts.done} of {counts.done + counts.todo} actionable items done
				</p>
			</div>
			{#if ui.editMode}
				<button type="button" class={btnPrimary} onclick={() => (genDialog = { open: true })}>
					<Plus class="size-4" /> Add generation
				</button>
			{/if}
		</div>

		<div class="grid gap-4 lg:grid-cols-3">
			<div class="{card} flex items-center gap-5 p-5 lg:col-span-2">
				<PokeballProgress percent={percent} size={104} accent="#ef4444" />
				<div class="min-w-0 flex-1">
					<p class="text-xs font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
						Overall completion
					</p>
					<div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
						<div>
							<p class="text-lg font-extrabold tabular-nums">{counts.done}</p>
							<p class="text-[11px] text-slate-500 dark:text-slate-400">items done</p>
						</div>
						<div>
							<p class="text-lg font-extrabold tabular-nums">{counts.todo}</p>
							<p class="text-[11px] text-slate-500 dark:text-slate-400">to go</p>
						</div>
						<div>
							<p class="text-lg font-extrabold tabular-nums">{formatPlaytime(playtime) ?? '—'}</p>
							<p class="text-[11px] text-slate-500 dark:text-slate-400">playtime</p>
						</div>
						<div>
							<p class="text-lg font-extrabold tabular-nums">{counts.deferred}</p>
							<p class="text-[11px] text-slate-500 dark:text-slate-400">deferred</p>
						</div>
					</div>
					<div class="mt-4">
						<ProgressBar {percent} accent="#ef4444" />
					</div>
				</div>
			</div>

			<div class="{card} flex flex-col justify-between p-5">
				<div>
					<p class="text-xs font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
						Up next
					</p>
					{#if upcoming}
						<p class="mt-2 text-sm font-semibold leading-snug">{upcoming.item.label}</p>
						<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
							{upcoming.game.title} · {upcoming.generation.name}
						</p>
					{:else}
						<p class="mt-2 text-sm font-semibold">Nothing left to do. Legendary.</p>
					{/if}
				</div>
				{#if upcoming}
					<a
						class="{btnGhost} mt-3 self-start"
						href="/gen/{upcoming.generation.id}/{upcoming.game.id}#item-{upcoming.item.id}"
					>
						Jump to item <ArrowRight class="size-3.5" />
					</a>
				{/if}
			</div>
		</div>

		<section>
			<h2 class="mb-3 text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				Generations
			</h2>
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each generations as generation (generation.id)}
					{@const genCounts = generationCounts(generation)}
					{@const genPercent = percentOf(genCounts)}
					{@const accent = genAccent(generation.number)}
					{@const calendar = generationCalendar(generation)}
					<div class="{card} group relative flex flex-col gap-3 p-5 transition-shadow hover:shadow-md">
						<div class="flex items-start justify-between gap-2">
							<div class="min-w-0">
								<p class="text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
									{generation.number === 0 ? 'Example' : `Generation ${generation.number}`}
								</p>
								<h3 class="truncate text-base font-bold">
									<a href="/gen/{generation.id}" class="after:absolute after:inset-0">{generation.name}</a>
								</h3>
								<p class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
									{generation.games.length} game{generation.games.length === 1 ? '' : 's'}
									{#if generationPlaytime(generation) > 0}
										· {formatPlaytime(generationPlaytime(generation))}
									{/if}
									{#if generation.oak}
										· Oak {oakPercent(oakCounts(generation.oak))}%
									{/if}
								</p>
								{#if generation.startDate && calendar}
									<p class="text-[11px] text-slate-400 dark:text-slate-500">
										{formatDateRange(generation.startDate, generation.endDate)} · {calendar.days}
										day{calendar.days === 1 ? '' : 's'}{calendar.ongoing ? ' so far' : ''}
									</p>
								{/if}
							</div>
							<PokeballProgress percent={genPercent} size={64} {accent} />
						</div>
						<div>
							<ProgressBar percent={genPercent} {accent} />
							<p class="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
								{genCounts.done} / {genCounts.done + genCounts.todo} actionable items
							</p>
						</div>
						{#if ui.editMode}
							<div class="relative z-10 flex items-center gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
								<button
									type="button"
									class={iconButton}
									title="Edit generation"
									onclick={() => (genDialog = { open: true, editing: generation.id })}
								>
									<Pencil class="size-3.5" />
								</button>
								<button
									type="button"
									class={iconButton}
									title="Move up"
									onclick={() => tracker.moveGeneration(generation.id, -1)}
								>
									<ChevronUp class="size-3.5" />
								</button>
								<button
									type="button"
									class={iconButton}
									title="Move down"
									onclick={() => tracker.moveGeneration(generation.id, 1)}
								>
									<ChevronDown class="size-3.5" />
								</button>
								<button
									type="button"
									class="{iconButton} hover:!text-rose-600 dark:hover:!text-rose-400"
									title="Delete generation"
									onclick={() => removeGeneration(generation.id, generation.name)}
								>
									<Trash2 class="size-3.5" />
								</button>
							</div>
						{/if}
					</div>
				{/each}

				{#if ui.editMode}
					<button
						type="button"
						class="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-5 text-sm font-semibold text-slate-500 transition-colors hover:border-slate-400 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-500 dark:hover:text-slate-200"
						onclick={() => (genDialog = { open: true })}
					>
						<Plus class="size-5" />
						Add generation
					</button>
				{/if}
			</div>
		</section>

		<section class="{card} p-5">
			<div class="flex items-center justify-between">
				<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
					Recent activity
				</h2>
				<a href="/changelog" class="text-xs font-semibold text-slate-600 hover:underline dark:text-slate-400">
					Full changelog
				</a>
			</div>
			{#if recent.length}
				<ul class="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
					{#each recent as entry (entry.id)}
						<li class="flex items-baseline gap-3 py-2">
							<span class="w-24 shrink-0 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
								{formatDate(entry.date)}
							</span>
							<span class="text-sm text-slate-700 dark:text-slate-300">{entry.text}</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 text-sm text-slate-500 dark:text-slate-400">
					No activity yet — tick something off and it will show up here.
				</p>
			{/if}
		</section>
	</div>
{/if}

{#if genDialog.open}
	<GenerationForm
		generation={genDialog.editing ? tracker.getGeneration(genDialog.editing) : undefined}
		onclose={() => (genDialog = { open: false })}
		onsubmit={(values) => {
			if (genDialog.editing) tracker.updateGeneration(genDialog.editing, values);
			else tracker.addGeneration(values);
			genDialog = { open: false };
		}}
	/>
{/if}

{#if importing}
	<div
		class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-white/85 backdrop-blur-sm dark:bg-slate-950/85"
		role="status"
		aria-live="polite"
	>
		<span
			class="size-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-800 dark:border-slate-700 dark:border-t-slate-200"
		></span>
		<p class="text-sm font-semibold">Restoring your backup and images…</p>
		<p class="text-xs text-slate-500 dark:text-slate-400">
			This only takes a moment. Please don't navigate away.
		</p>
	</div>
{/if}
