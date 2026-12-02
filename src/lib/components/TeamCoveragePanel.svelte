<script lang="ts">
	import type { TeamSlot } from '#lib/types';
	import {
		defensiveProfile,
		filledSlots,
		offensiveCoverage,
		uncoveredTypes,
		weakTypes
	} from '#lib/data/team';

	interface Props {
		generation: number;
		slots: (TeamSlot | null)[];
	}

	let { generation, slots }: Props = $props();

	let members = $derived(filledSlots(slots));
	let defensive = $derived(defensiveProfile(generation, slots));
	let offensive = $derived(offensiveCoverage(generation, slots));
	let warnings = $derived(weakTypes(generation, slots, 3));
	let uncovered = $derived(uncoveredTypes(generation, slots));

	function defensiveTone(entry: { weak: number; resist: number; immune: number }): string {
		if (entry.weak >= 3) return 'bg-rose-500 text-white';
		if (entry.weak > entry.resist) return 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200';
		if (entry.resist > entry.weak) return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200';
		if (entry.immune > 0) return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
		return 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
	}

	function defensiveTitle(entry: { type: string; members: { name: string; multiplier: number }[] }): string {
		return entry.members
			.map((member) => `${member.name}: ${member.multiplier === 0 ? 'immune' : `×${member.multiplier}`}`)
			.join('\n');
	}

	function offensiveTone(entry: { covered: boolean; resisted: number; immune: number }): string {
		if (entry.covered) return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200';
		if (entry.resisted + entry.immune > 0) return 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200';
		return 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
	}
</script>

<div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900">
	<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
		<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
			Damage coverage
		</h2>
		<p class="text-[11px] text-slate-400 dark:text-slate-500">
			{members.length} / 6 Pokémon · {generation === 1 ? 'Gen 1 type chart' : 'Gen ' + generation + ' type chart'}
		</p>
	</div>

	{#if members.length === 0}
		<p class="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
			Add Pokémon to see the team's defensive and offensive type coverage.
		</p>
	{:else}
		<div class="grid gap-5 lg:grid-cols-2">
			<div>
				<h3 class="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
					Defensive — incoming damage
				</h3>
				<p class="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
					How many team members are weak, resistant or immune to each attacking type.
				</p>
				<div class="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-4">
					{#each defensive as entry (entry.type)}
						<div
							class="rounded-lg px-2 py-1.5 {defensiveTone(entry)}"
							title={defensiveTitle(entry)}
						>
							<p class="truncate text-[11px] font-bold">{entry.type}</p>
							<p class="text-[10px] opacity-80">
								{#if entry.weak > 0}<span class="font-semibold">{entry.weak} weak</span>{/if}
								{#if entry.resist > 0}<span class="font-semibold">{entry.resist} resist</span>{/if}
								{#if entry.immune > 0}<span class="font-semibold">{entry.immune} immune</span>{/if}
							</p>
						</div>
					{/each}
				</div>
			</div>

			<div>
				<h3 class="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
					Offensive — super-effective moves
				</h3>
				<p class="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
					Green types are hit super effectively by at least one damaging team move.
				</p>
				<div class="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-4">
					{#each offensive as entry (entry.type)}
						<div class="rounded-lg px-2 py-1.5 {offensiveTone(entry)}">
							<p class="truncate text-[11px] font-bold">{entry.type}</p>
							<p class="text-[10px] opacity-80">
								{#if entry.covered}
									<span class="font-semibold">covered ×{entry.superEffective}</span>
								{:else}
									<span>no SE move</span>
								{/if}
							</p>
						</div>
					{/each}
				</div>
			</div>
		</div>

		<div class="mt-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
			{#if warnings.length > 0}
				<p>
					<span class="font-semibold text-rose-600 dark:text-rose-400">Shared weaknesses:</span>
					{warnings.map((entry) => `${entry.type} (${entry.weak})`).join(', ')}
				</p>
			{/if}
			{#if uncovered.length > 0}
				<p>
					<span class="font-semibold text-amber-600 dark:text-amber-400">Not hit super effectively:</span>
					{uncovered.join(', ')}
				</p>
			{/if}
			{#if warnings.length === 0 && uncovered.length === 0}
				<p class="text-emerald-600 dark:text-emerald-400">
					No shared weaknesses or uncovered types — nice balance.
				</p>
			{/if}
		</div>
	{/if}
</div>
