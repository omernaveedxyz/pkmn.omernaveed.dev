<script lang="ts">
	import type { Team, TeamSlot } from '#lib/types';
	import { exportShowdownTeam, parseShowdownTeam } from '#lib/data/showdown';
	import { teamGenerationLabel } from '#lib/data/team-meta';
	import { toast } from '#lib/ui/toast.svelte';
	import { teamButtonPrimary, teamButtonSecondary, teamTextarea } from '#lib/ui/team-classes';
	import Modal from './Modal.svelte';

	interface Props {
		team: Team;
		onapply: (slots: (TeamSlot | null)[]) => void;
		onclose: () => void;
	}

	let { team, onapply, onclose }: Props = $props();

	let mode = $state<'import' | 'export'>('export');
	let importText = $state('');
	let exported = $derived(exportShowdownTeam(team.generation, team.slots));

	let parsed = $derived.by(() => {
		if (mode !== 'import' || !importText.trim()) return null;
		return parseShowdownTeam(team.generation, importText);
	});
	let errors = $derived(parsed?.errors ?? []);

	async function copy() {
		try {
			await navigator.clipboard.writeText(exported);
			toast.push('Team copied to the clipboard.');
		} catch {
			toast.push('Could not copy — select the text and copy it manually.', 'error');
		}
	}

	function apply() {
		if (!parsed) return;
		onapply(parsed.slots);
		const filled = parsed.slots.filter(Boolean).length;
		toast.push(
			filled === 0 ? 'No Pokémon could be imported.' : `Imported ${filled} Pokémon.`,
			filled === 0 ? 'error' : 'success'
		);
		onclose();
	}
</script>

<Modal open={true} title="Pokémon Showdown team — {team.title}" {onclose} width="max-w-2xl">
	<div class="mb-3 flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
		{#each [{ id: 'export', label: 'Export' }, { id: 'import', label: 'Import' }] as tab (tab.id)}
			<button
				type="button"
				class="flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors {mode === tab.id
					? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
					: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}"
				onclick={() => {
					mode = tab.id as 'import' | 'export';
				}}
			>
				{tab.label}
			</button>
		{/each}
	</div>

	{#if mode === 'export'}
		<textarea
			class="{teamTextarea} min-h-64 font-mono"
			readonly
			value={exported || 'This team is empty.'}
		></textarea>
		<p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
			Paste this into Pokémon Showdown's teambuilder, or keep it as a portable copy. Built for
			{teamGenerationLabel(team.generation)}.
		</p>
	{:else}
		<label class="sr-only" for="showdown-import">Paste a Showdown team</label>
		<textarea
			id="showdown-import"
			class="{teamTextarea} min-h-64 font-mono"
			bind:value={importText}
			placeholder={'Charizard @ Charizardite X\nAbility: Blaze\n- Flamethrower\n- Dragon Claw'}
		></textarea>
		<p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
			Paste a team exported from Pokémon Showdown. It is matched against
			{teamGenerationLabel(team.generation)} legality; anything unavailable is skipped.
		</p>
		{#if parsed && errors.length > 0}
			<ul class="mt-2 max-h-24 overflow-y-auto rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
				{#each errors.slice(0, 6) as error (error)}
					<li>{error}</li>
				{/each}
				{#if errors.length > 6}
					<li>…and {errors.length - 6} more.</li>
				{/if}
			</ul>
		{/if}
	{/if}

	{#snippet footer()}
		<button type="button" class={teamButtonSecondary} onclick={onclose}>Cancel</button>
		{#if mode === 'export'}
			<button type="button" class={teamButtonPrimary} onclick={copy} disabled={!exported}>
				Copy team
			</button>
		{:else}
			<button
				type="button"
				class={teamButtonPrimary}
				onclick={apply}
				disabled={!parsed || parsed.slots.every((slot) => !slot)}
			>
				Replace team with import
			</button>
		{/if}
	{/snippet}
</Modal>
