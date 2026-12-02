<script lang="ts">
	import { X } from '@lucide/svelte';
	import type { TeamSlot } from '#lib/types';
	import {
		defensiveMembersForType,
		defensiveProfile,
		filledSlots,
		offensiveCoverage,
		offensiveMovesForType,
		uncoveredTypes,
		weakTypes
	} from '#lib/data/team';
	import { serebiiMoveUrl, teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';

	interface Props {
		generation: number;
		slots: (TeamSlot | null)[];
	}

	let { generation, slots }: Props = $props();

	type Selection = { kind: 'defensive' | 'offensive'; type: string };
	let selected = $state<Selection | null>(null);

	let members = $derived(filledSlots(slots));
	let defensive = $derived(defensiveProfile(generation, slots));
	let offensive = $derived(offensiveCoverage(generation, slots));
	let warnings = $derived(weakTypes(generation, slots, 3));
	let uncovered = $derived(uncoveredTypes(generation, slots));

	let detailMembers = $derived(
		selected?.kind === 'defensive'
			? [...defensiveMembersForType(generation, slots, selected.type)].sort(
					(a, b) => b.multiplier - a.multiplier || a.name.localeCompare(b.name)
				)
			: []
	);
	let detailMoves = $derived(
		selected?.kind === 'offensive'
			? [...offensiveMovesForType(generation, slots, selected.type)].sort(
					(a, b) => b.multiplier - a.multiplier || a.moveName.localeCompare(b.moveName)
				)
			: []
	);

	function toggle(kind: Selection['kind'], type: string) {
		selected =
			selected && selected.kind === kind && selected.type === type ? null : { kind, type };
	}

	function isSelected(kind: Selection['kind'], type: string): boolean {
		return selected?.kind === kind && selected.type === type;
	}

	function defensiveTone(entry: { weak: number; resist: number; immune: number }): string {
		if (entry.weak >= 3) return 'bg-rose-500 text-white';
		if (entry.weak > entry.resist)
			return 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200';
		if (entry.resist > entry.weak)
			return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200';
		if (entry.immune > 0) return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
		return 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
	}

	function defensiveTitle(entry: {
		type: string;
		members: { name: string; multiplier: number }[];
	}): string {
		return entry.members
			.map(
				(member) =>
					`${member.name}: ${member.multiplier === 0 ? 'immune' : `×${member.multiplier}`}`
			)
			.join('\n');
	}

	function offensiveTone(entry: { covered: boolean; resisted: number; immune: number }): string {
		if (entry.covered)
			return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200';
		if (entry.resisted + entry.immune > 0)
			return 'bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200';
		return 'bg-slate-50 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
	}

	function multiplierLabel(multiplier: number): string {
		if (multiplier === 0) return 'Immune';
		if (multiplier === 0.25) return '×¼';
		if (multiplier === 0.5) return '×½';
		return `×${multiplier}`;
	}

	function multiplierTone(multiplier: number): string {
		if (multiplier === 0) return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
		if (multiplier > 1) return 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200';
		if (multiplier < 1)
			return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200';
		return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
	}

	function moveResult(multiplier: number): string {
		if (multiplier === 0) return 'Immune';
		if (multiplier > 1) return 'Super effective';
		if (multiplier < 1) return 'Resisted';
		return 'Neutral';
	}

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}
</script>

<div
	class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
>
	<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
		<div>
			<h2 class="text-sm font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
				Damage coverage
			</h2>
			<p class="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
				Click any type to see which Pokémon or moves are involved.
			</p>
		</div>
		<p class="text-xs text-slate-400 dark:text-slate-500">
			{members.length} / 6 Pokémon · {generation === 1
				? 'Gen 1 type chart'
				: `Gen ${generation} type chart`}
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
				<p class="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
					How many team members are weak, resistant or immune to each attacking type.
				</p>
				<div class="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
					{#each defensive as entry (entry.type)}
						<button
							type="button"
							class="rounded-lg px-2.5 py-2 text-left transition-shadow {defensiveTone(entry)} {isSelected(
								'defensive',
								entry.type
							)
								? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900'
								: ''}"
							title={defensiveTitle(entry)}
							aria-pressed={isSelected('defensive', entry.type)}
							onclick={() => toggle('defensive', entry.type)}
						>
							<span class="block truncate text-[11px] font-bold">{entry.type}</span>
							<span class="block text-[10px] opacity-80">
								{#if entry.weak > 0}<span class="font-semibold">{entry.weak} weak</span>{/if}
								{#if entry.resist > 0}<span class="font-semibold">{entry.resist} resist</span>{/if}
								{#if entry.immune > 0}<span class="font-semibold">{entry.immune} immune</span>{/if}
							</span>
						</button>
					{/each}
				</div>
			</div>

			<div>
				<h3 class="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
					Offensive — super-effective moves
				</h3>
				<p class="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
					Green types are hit super effectively by at least one damaging team move.
				</p>
				<div class="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
					{#each offensive as entry (entry.type)}
						<button
							type="button"
							class="rounded-lg px-2.5 py-2 text-left transition-shadow {offensiveTone(entry)} {isSelected(
								'offensive',
								entry.type
							)
								? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900'
								: ''}"
							aria-pressed={isSelected('offensive', entry.type)}
							onclick={() => toggle('offensive', entry.type)}
						>
							<span class="block truncate text-[11px] font-bold">{entry.type}</span>
							<span class="block text-[10px] opacity-80">
								{#if entry.covered}
									<span class="font-semibold">covered ×{entry.superEffective}</span>
								{:else}
									<span>no SE move</span>
								{/if}
							</span>
						</button>
					{/each}
				</div>
			</div>
		</div>

		{#if selected}
			<div
				class="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
				aria-live="polite"
			>
				<div class="mb-2 flex items-start justify-between gap-2">
					<div>
						<h3 class="text-sm font-bold">
							{#if selected.kind === 'defensive'}
								Incoming {selected.type} damage
							{:else}
								{selected.type} — team moves
							{/if}
						</h3>
						<p class="text-xs text-slate-500 dark:text-slate-400">
							{#if selected.kind === 'defensive'}
								Each team member's multiplier against {selected.type}-type attacks.
							{:else}
								How each damaging move fares against {selected.type}-type Pokémon.
							{/if}
						</p>
					</div>
					<button
						type="button"
						class="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-100"
						onclick={() => (selected = null)}
						aria-label="Close type details"
					>
						<X class="size-4" />
					</button>
				</div>

				{#if selected.kind === 'defensive'}
					<ul class="grid gap-1.5 sm:grid-cols-2">
						{#each detailMembers as member, index (index)}
							<li
								class="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 dark:bg-slate-900"
							>
								<img
									src={teamSpriteUrl(generation, member.sprite)}
									data-dex={member.dex}
									alt=""
									class="size-8 shrink-0 object-contain [image-rendering:pixelated]"
									loading="lazy"
									onerror={fallback}
								/>
								<span class="min-w-0 flex-1 truncate text-sm font-medium">{member.name}</span>
								<span
									class="rounded-full px-2 py-0.5 text-[11px] font-bold {multiplierTone(
										member.multiplier
									)}"
									>{multiplierLabel(member.multiplier)}</span
								>
							</li>
						{/each}
					</ul>
				{:else}
					{#if detailMoves.length === 0}
						<p class="py-2 text-sm text-slate-500 dark:text-slate-400">
							This team has no damaging moves.
						</p>
					{:else}
						<ul class="grid gap-1.5 sm:grid-cols-2">
							{#each detailMoves as move, index (index)}
								{@const moveUrl = serebiiMoveUrl(move.moveName, generation)}
								<li
									class="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 dark:bg-slate-900"
								>
									<img
										src={teamSpriteUrl(generation, move.sprite)}
										data-dex={move.dex}
										alt=""
										class="size-8 shrink-0 object-contain [image-rendering:pixelated]"
										loading="lazy"
										onerror={fallback}
									/>
									<span class="min-w-0 flex-1">
										<span class="block truncate text-sm font-medium">{move.moveName}</span>
										<span class="block truncate text-[11px] text-slate-400">{move.pokemon}</span>
									</span>
									{#if moveUrl}
										<a
											href={moveUrl}
											target="_blank"
											rel="noreferrer"
											class="text-[11px] font-semibold text-slate-400 underline hover:text-slate-700 dark:hover:text-slate-200"
											title="Serebii move page — {move.moveName}"
											>Serebii</a
										>
									{/if}
									<span
										class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold {move.multiplier ===
										0
											? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
											: move.multiplier > 1
												? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
												: move.multiplier < 1
													? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
													: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}"
										>{moveResult(move.multiplier)}</span
									>
								</li>
							{/each}
						</ul>
					{/if}
				{/if}
			</div>
		{/if}

		<div class="mt-4 space-y-1 text-xs text-slate-600 dark:text-slate-400">
			{#if warnings.length > 0}
				<p>
					<span class="font-semibold text-rose-600 dark:text-rose-400">Shared weaknesses:</span>
					{warnings.map((entry) => `${entry.type} (${entry.weak})`).join(', ')}
				</p>
			{/if}
			{#if uncovered.length > 0}
				<p>
					<span class="font-semibold text-amber-600 dark:text-amber-400"
						>Not hit super effectively:</span
					>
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
