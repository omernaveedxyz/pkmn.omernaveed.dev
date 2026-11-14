<script lang="ts">
	import type { Game } from '#lib/types';
	import { formatPlaytime, parsePlaytime } from '#lib/data/dates';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	interface Props {
		game?: Game;
		onclose: () => void;
		onsubmit: (values: {
			title: string;
			role: string;
			language: string;
			goal: string;
			goalUrl?: string;
			totalPlaytime?: number;
		}) => void;
	}

	let { game, onclose, onsubmit }: Props = $props();

	let title = $state(game?.title ?? '');
	let role = $state(game?.role ?? 'Traditional playthrough');
	let language = $state(game?.language ?? 'ENG');
	let goal = $state(game?.goal ?? '');
	let goalUrl = $state(game?.goalUrl ?? '');
	let playtime = $state(formatPlaytime(game?.totalPlaytime ?? null) ?? '');
	let error = $state('');

	const roleSuggestions = [
		'Traditional playthrough',
		'Professor Oak Co-Op (main)',
		'Professor Oak Co-Op (side)',
		'Nuzlocke',
		'Casual playthrough',
		'Extra'
	];

	function submit(event: SubmitEvent) {
		event.preventDefault();
		let totalPlaytime: number | undefined;
		if (playtime.trim()) {
			const parsed = parsePlaytime(playtime);
			if (parsed === null) {
				error = 'Could not read the playtime. Try "50H 18M" or "3018" (minutes).';
				return;
			}
			totalPlaytime = parsed;
		}
		onsubmit({
			title: title.trim() || 'Untitled game',
			role: role.trim() || 'Traditional playthrough',
			language: language.trim().toUpperCase() || 'ENG',
			goal: goal.trim(),
			goalUrl: goalUrl.trim() || undefined,
			totalPlaytime
		});
	}
</script>

<Modal open={true} title={game ? 'Edit game' : 'Add game'} {onclose} width="max-w-xl">
	<form id="game-form" class="space-y-4" onsubmit={submit}>
		<div>
			<label class={labelClass} for="game-title">Title</label>
			<input
				id="game-title"
				class="{input} mt-1"
				bind:value={title}
				placeholder="e.g. Pokémon Red Version"
				autofocus
			/>
		</div>
		<div class="grid grid-cols-2 gap-3">
			<div>
				<label class={labelClass} for="game-role">Designation / role</label>
				<input id="game-role" class="{input} mt-1" list="role-options" bind:value={role} />
				<datalist id="role-options">
					{#each roleSuggestions as suggestion}
						<option value={suggestion}></option>
					{/each}
				</datalist>
			</div>
			<div>
				<label class={labelClass} for="game-language">Language</label>
				<input
					id="game-language"
					class="{input} mt-1"
					list="language-options"
					bind:value={language}
				/>
				<datalist id="language-options">
					{#each ['ENG', 'JPN', 'GER', 'FRA', 'ITA', 'SPA', 'KOR'] as option}
						<option value={option}></option>
					{/each}
				</datalist>
			</div>
		</div>
		<div>
			<label class={labelClass} for="game-goal">Goal</label>
			<textarea
				id="game-goal"
				class="{input} mt-1 min-h-20"
				bind:value={goal}
				placeholder="What does finishing this game mean for the challenge?"
			></textarea>
		</div>
		<div>
			<label class={labelClass} for="game-goal-url">Goal link (optional)</label>
			<input
				id="game-goal-url"
				type="url"
				class="{input} mt-1"
				bind:value={goalUrl}
				placeholder="https://… supporting document or guide"
			/>
		</div>
		<div>
			<label class={labelClass} for="game-playtime">Total playtime (optional)</label>
			<input
				id="game-playtime"
				class="{input} mt-1"
				bind:value={playtime}
				placeholder="e.g. 112H 20M — or leave blank to use milestone times"
			/>
		</div>
		{#if error}
			<p class="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
		{/if}
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose}>Cancel</button>
		<button type="submit" form="game-form" class={btnPrimary}>
			{game ? 'Save changes' : 'Add game'}
		</button>
	{/snippet}
</Modal>
