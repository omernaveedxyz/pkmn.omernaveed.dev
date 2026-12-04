<script lang="ts">
	import { ExternalLink, Plus, X } from '@lucide/svelte';
	import type { TeamSlot } from '#lib/types';
	import {
		abilityOptions,
		baseStatTotal,
		getItemName,
		hiddenPowerPowerRange,
		hiddenPowerTypes,
		isMoveLegal,
		itemsForGeneration,
		movePowerLabel,
		slotMove,
		speciesSnapshot,
		statRows as baseStatRows
	} from '#lib/data/team';
	import { serebiiMoveUrl, teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';
	import { serebiiPokedexUrl } from '#lib/data/oak';
	import { teamInput, teamLabel } from '#lib/ui/team-classes';
	import { typeChipClass } from '#lib/ui/type-colors';
	import TeamMovePicker from './TeamMovePicker.svelte';

	interface Props {
		generation: number;
		index: number;
		slot: TeamSlot | null;
		onpick: () => void;
		onchange: (patch: Partial<TeamSlot>) => void;
		onremove: () => void;
	}

	let { generation, index, slot, onpick, onchange, onremove }: Props = $props();

	let moveDialog = $state<number | null>(null);

	let snapshot = $derived(slot ? speciesSnapshot(generation, slot.speciesId) : undefined);
	let abilities = $derived(slot ? abilityOptions(generation, slot.speciesId) : []);
	let items = $derived(itemsForGeneration(generation));
	let stats = $derived(slot ? baseStatRows(generation, slot.speciesId) : []);
	let total = $derived(slot ? baseStatTotal(generation, slot.speciesId) : 0);
	let serebii = $derived(slot ? serebiiPokedexUrl(slot.dex, generation) : null);
	let pickedMoves = $derived(
		slot ? slot.moves.map((moveId) => slotMove(generation, slot, moveId)) : []
	);
	let hpTypes = $derived(hiddenPowerTypes(generation));
	let hpRange = $derived(hiddenPowerPowerRange(generation));

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}

	function setMove(position: number, moveId: string) {
		if (!slot) return;
		const moves = [...slot.moves];
		// Append when the picker targets a trailing empty row instead of leaving
		// a hole that the stored slot would silently drop on the next load.
		moves[Math.min(position, moves.length)] = moveId;
		onchange({
			moves,
			hiddenPower: moves.includes('hiddenpower') ? slot.hiddenPower : undefined
		});
	}

	function removeMove(position: number) {
		if (!slot) return;
		const moves = slot.moves.filter((_, i) => i !== position);
		onchange({
			moves,
			hiddenPower: moves.includes('hiddenpower') ? slot.hiddenPower : undefined
		});
	}

	function setHiddenPowerType(type: string) {
		if (!slot) return;
		const next = { ...(slot.hiddenPower ?? {}) };
		if (type) next.type = type;
		else delete next.type;
		// Power is fixed from Gen 6 onward.
		if (hpRange && hpRange.min === hpRange.max) {
			if (next.type) next.power = hpRange.max;
			else delete next.power;
		}
		onchange({ hiddenPower: next.type || next.power !== undefined ? next : undefined });
	}

	function setHiddenPowerPower(value: string) {
		if (!slot) return;
		const next = { ...(slot.hiddenPower ?? {}) };
		const power = Number(value);
		if (value && Number.isFinite(power) && hpRange) {
			next.power = Math.min(hpRange.max, Math.max(hpRange.min, Math.round(power)));
		} else {
			delete next.power;
		}
		onchange({ hiddenPower: next.type || next.power !== undefined ? next : undefined });
	}
</script>

{#if !slot}
	<button
		type="button"
		onclick={onpick}
		class="flex min-h-64 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-4 text-slate-500 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800/40 dark:hover:text-slate-200"
	>
		<span class="flex size-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
			<Plus class="size-6" />
		</span>
		<span class="text-sm font-semibold">Add Pokémon</span>
		<span class="text-xs text-slate-400 dark:text-slate-500">Slot {index + 1}</span>
	</button>
{:else}
	<div
		class="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="flex items-start gap-3">
			<img
				src={teamSpriteUrl(generation, slot.sprite)}
				data-dex={slot.dex}
				alt=""
				class="size-16 shrink-0 object-contain [image-rendering:pixelated]"
				onerror={fallback}
			/>
			<div class="min-w-0 flex-1">
				<div class="flex items-start justify-between gap-2">
					<div class="min-w-0">
						<p class="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
							Slot {index + 1}
						</p>
						<h3 class="truncate text-lg font-extrabold tracking-tight">{slot.name}</h3>
					</div>
					<button
						type="button"
						onclick={onremove}
						class="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
						title="Remove {slot.name}"
						aria-label="Remove {slot.name}"
					>
						<X class="size-4" />
					</button>
				</div>
				<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
					{#each snapshot?.types ?? [] as type (type)}
						<span class="rounded-full px-2 py-0.5 text-[11px] font-bold {typeChipClass(type)}"
							>{type}</span
						>
					{/each}
					{#if serebii}
						<a
							href={serebii}
							target="_blank"
							rel="noreferrer"
							class="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-500 no-underline transition-colors hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
							title="Serebii Pokédex — {slot.name}"
						>
							Serebii <ExternalLink class="size-3" />
						</a>
					{/if}
				</div>
			</div>
		</div>

		<div class="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5">
			{#each stats as stat (stat.key)}
				<div>
					<div class="flex items-baseline justify-between gap-2 text-xs">
						<span class="truncate font-semibold text-slate-500 dark:text-slate-400"
							>{stat.label}</span
						>
						<span class="font-bold tabular-nums">{stat.value}</span>
					</div>
					<div class="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
						<div
							class="h-full rounded-full bg-slate-500 dark:bg-slate-400"
							style="width: {Math.min(100, (stat.value / 255) * 100)}%"
						></div>
					</div>
				</div>
			{/each}
		</div>
		<p class="mt-2 text-right text-[11px] text-slate-400 dark:text-slate-500">
			BST <span class="font-semibold tabular-nums">{total}</span>
		</p>

		<div class="mt-3 space-y-2.5">
			{#if abilities.length > 0}
				<div>
					<label class={teamLabel} for="team-ability-{index}">Ability</label>
					<select
						id="team-ability-{index}"
						class="{teamInput} mt-1"
						value={slot.ability ?? ''}
						onchange={(event) => onchange({ ability: event.currentTarget.value || undefined })}
					>
						<option value="">—</option>
						{#each abilities as ability (ability)}
							<option value={ability}>{ability}</option>
						{/each}
					</select>
				</div>
			{/if}

			{#if generation >= 2}
				<div>
					<label class={teamLabel} for="team-item-{index}">Held item</label>
					<select
						id="team-item-{index}"
						class="{teamInput} mt-1"
						value={slot.item ?? ''}
						onchange={(event) => onchange({ item: event.currentTarget.value || undefined })}
					>
						<option value="">— No item</option>
						{#each items as item (item.id)}
							<option value={item.id}>{item.name}</option>
						{/each}
					</select>
				</div>
			{/if}
		</div>

		<div class="mt-4">
			<p
				class="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-widest text-slate-400 uppercase"
			>
				<span>Moves</span>
				<span>{slot.moves.length} / 4</span>
			</p>
			<div class="space-y-1.5">
				{#each Array(4) as _, position (position)}
					{@const move = pickedMoves[position]}
					{@const moveId = slot.moves[position]}
					{#if move}
						{@const moveUrl = serebiiMoveUrl(move.name, generation)}
						{@const learnableMove = isMoveLegal(generation, slot.speciesId, move.id)}
						<div
							class="rounded-lg border {learnableMove
								? 'border-slate-200 dark:border-slate-800'
								: 'border-amber-200 dark:border-amber-900/60'}"
						>
							<div class="flex items-center gap-2 px-2.5 py-2">
								<button
									type="button"
									class="min-w-0 flex-1 text-left"
									onclick={() => (moveDialog = position)}
									title="Change move"
								>
									<span class="block truncate text-sm font-semibold">{move.name}</span>
									<span class="text-[11px] text-slate-400">{movePowerLabel(move)}</span>
								</button>
								{#if !learnableMove}
									<span
										class="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
										title="{slot.name} can't normally learn this move in this generation"
										>Not learnable</span
									>
								{/if}
								{#if moveId !== 'hiddenpower' || slot.hiddenPower?.type}
									<span
										class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold {typeChipClass(move.type)}"
										>{move.type}</span
									>
								{/if}
								{#if moveUrl}
									<a
										href={moveUrl}
										target="_blank"
										rel="noreferrer"
										class="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
										title="Serebii move page — {move.name}"
										aria-label="Serebii page for {move.name}"
									>
										<ExternalLink class="size-3.5" />
									</a>
								{/if}
								<button
									type="button"
									class="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
									onclick={() => removeMove(position)}
									aria-label="Remove {move.name}"
								>
									<X class="size-3.5" />
								</button>
							</div>
							{#if moveId === 'hiddenpower' && hpTypes.length > 0}
								<div
									class="flex flex-wrap items-center gap-2 border-t border-slate-100 px-2.5 py-1.5 dark:border-slate-800"
								>
									<label class="sr-only" for="hp-type-{index}">Hidden Power type</label>
									<select
										id="hp-type-{index}"
										class="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
										value={slot.hiddenPower?.type ?? ''}
										onchange={(event) => setHiddenPowerType(event.currentTarget.value)}
									>
										<option value="">Type…</option>
										{#each hpTypes as hpType (hpType)}
											<option value={hpType}>{hpType}</option>
										{/each}
									</select>
									{#if hpRange && hpRange.min !== hpRange.max}
										<label class="sr-only" for="hp-power-{index}">Hidden Power power</label>
										<input
											id="hp-power-{index}"
											type="number"
											class="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
											min={hpRange.min}
											max={hpRange.max}
											step="1"
											placeholder="BP"
											value={slot.hiddenPower?.power ?? ''}
											onchange={(event) => setHiddenPowerPower(event.currentTarget.value)}
										/>
										<span class="text-[11px] text-slate-400"
											>BP ({hpRange.min}–{hpRange.max})</span
										>
									{:else if hpRange}
										<span class="text-[11px] text-slate-400">Fixed {hpRange.max} BP</span>
									{/if}
								</div>
							{/if}
						</div>
					{:else if position === slot.moves.length}
						<button
							type="button"
							onclick={() => (moveDialog = position)}
							class="flex min-h-10 w-full items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-400 transition-colors hover:border-slate-400 hover:text-slate-600 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 dark:hover:text-slate-300"
						>
							<Plus class="size-4" /> Add move
						</button>
					{/if}
				{/each}
			</div>
		</div>
	</div>

	{#if moveDialog !== null}
		<TeamMovePicker
			{generation}
			speciesId={slot.speciesId}
			speciesName={slot.name}
			exclude={slot.moves.filter((_, position) => position !== moveDialog)}
			onpick={(move) => {
				if (moveDialog !== null) setMove(moveDialog, move.id);
				moveDialog = null;
			}}
			onclose={() => (moveDialog = null)}
		/>
	{/if}
{/if}
