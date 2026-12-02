<script lang="ts">
	import { ExternalLink, Plus, X } from '@lucide/svelte';
	import type { TeamSlot, TeamGender } from '#lib/types';
	import {
		abilityOptions,
		baseStatTotal,
		genderLabel,
		genderOptions,
		getItemName,
		getMove,
		itemsForGeneration,
		movePowerLabel,
		speciesSnapshot,
		statRows as baseStatRows
	} from '#lib/data/team';
	import { teamSpriteFallbackUrl, teamSpriteUrl } from '#lib/data/team-meta';
	import { serebiiPokedexUrl } from '#lib/data/oak';
	import { input, label as labelClass } from '#lib/ui/classes';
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
	let genders = $derived(slot ? genderOptions(generation, slot.speciesId) : []);
	let items = $derived(itemsForGeneration(generation));
	let stats = $derived(slot ? baseStatRows(generation, slot.speciesId) : []);
	let total = $derived(slot ? baseStatTotal(generation, slot.speciesId) : 0);
	let serebii = $derived(slot ? serebiiPokedexUrl(slot.dex, generation) : null);
	let pickedMoves = $derived(
		slot ? slot.moves.map((moveId) => getMove(generation, moveId)) : []
	);

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		image.onerror = null;
		image.src = teamSpriteFallbackUrl(Number(image.dataset.dex ?? 0));
	}

	function setMove(position: number, moveId: string) {
		if (!slot) return;
		const moves = [...slot.moves];
		moves[position] = moveId;
		onchange({ moves });
	}

	function removeMove(position: number) {
		if (!slot) return;
		onchange({ moves: slot.moves.filter((_, i) => i !== position) });
	}
</script>

{#if !slot}
	<button
		type="button"
		onclick={onpick}
		class="flex min-h-56 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-4 text-slate-500 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800/40 dark:hover:text-slate-200"
	>
		<span class="flex size-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
			<Plus class="size-5" />
		</span>
		<span class="text-sm font-semibold">Add Pokémon</span>
		<span class="text-[11px] text-slate-400 dark:text-slate-500">Slot {index + 1}</span>
	</button>
{:else}
	<div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
						<p class="text-[10px] font-bold tracking-widest text-slate-400 uppercase">Slot {index + 1}</p>
						<h3 class="truncate text-base font-extrabold tracking-tight">{slot.name}</h3>
					</div>
					<button
						type="button"
						onclick={onremove}
						class="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
						title="Remove {slot.name}"
						aria-label="Remove {slot.name}"
					>
						<X class="size-4" />
					</button>
				</div>
				<div class="mt-1 flex flex-wrap items-center gap-1">
					{#each snapshot?.types ?? [] as type (type)}
						<span class="rounded-full px-1.5 py-0.5 text-[10px] font-bold {typeChipClass(type)}">{type}</span>
					{/each}
					{#if serebii}
						<a
							href={serebii}
							target="_blank"
							rel="noreferrer"
							class="inline-flex items-center gap-0.5 rounded-full border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 no-underline hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
							title="Serebii Pokédex — {slot.name}"
						>
							Serebii <ExternalLink class="size-2.5" />
						</a>
					{/if}
				</div>
			</div>
		</div>

		<div class="mt-3 grid grid-cols-2 gap-2">
			{#each stats as stat (stat.key)}
				<div>
					<div class="flex items-baseline justify-between text-[10px]">
						<span class="font-semibold text-slate-500 dark:text-slate-400">{stat.label}</span>
						<span class="font-bold tabular-nums">{stat.value}</span>
					</div>
					<div class="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
						<div
							class="h-full rounded-full bg-slate-500 dark:bg-slate-400"
							style="width: {Math.min(100, (stat.value / 255) * 100)}%"
						></div>
					</div>
				</div>
			{/each}
		</div>
		<p class="mt-1 text-right text-[10px] text-slate-400 dark:text-slate-500">
			BST <span class="font-semibold tabular-nums">{total}</span>
		</p>

		<div class="mt-3 space-y-2">
			{#if abilities.length > 0}
				<label class={labelClass} for="team-ability-{index}">Ability</label>
				<select
					id="team-ability-{index}"
					class={input}
					value={slot.ability ?? ''}
					onchange={(event) => onchange({ ability: event.currentTarget.value || undefined })}
				>
					<option value="">—</option>
					{#each abilities as ability (ability)}
						<option value={ability}>{ability}</option>
					{/each}
				</select>
			{/if}

			{#if genders.length > 0}
				{#if genders.length === 1}
					<p class="text-[11px] text-slate-500 dark:text-slate-400">
						Gender: <span class="font-semibold">{genderLabel(genders[0])}</span>
					</p>
				{:else}
					<label class={labelClass} for="team-gender-{index}">Gender</label>
					<select
						id="team-gender-{index}"
						class={input}
						value={slot.gender ?? ''}
						onchange={(event) =>
							onchange({ gender: (event.currentTarget.value || undefined) as TeamGender | undefined })}
					>
						<option value="">—</option>
						{#each genders as gender (gender)}
							<option value={gender}>{genderLabel(gender)}</option>
						{/each}
					</select>
				{/if}
			{:else if generation >= 2}
				<p class="text-[11px] text-slate-500 dark:text-slate-400">Genderless</p>
			{/if}

			{#if generation >= 2}
				<label class={labelClass} for="team-item-{index}">Held item</label>
				<select
					id="team-item-{index}"
					class={input}
					value={slot.item ?? ''}
					onchange={(event) => onchange({ item: event.currentTarget.value || undefined })}
				>
					<option value="">— No item</option>
					{#each items as item (item.id)}
						<option value={item.id}>{item.name}</option>
					{/each}
				</select>
			{/if}
		</div>

		<div class="mt-3">
			<p class="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
				<span>Moves</span>
				<span>{slot.moves.length} / 4</span>
			</p>
			<div class="space-y-1">
				{#each Array(4) as _, position (position)}
					{@const move = pickedMoves[position]}
					{#if move}
						<div class="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-800">
							<button
								type="button"
								class="min-w-0 flex-1 text-left"
								onclick={() => (moveDialog = position)}
								title="Change move"
							>
								<span class="block truncate text-xs font-medium">{move.name}</span>
								<span class="text-[10px] text-slate-400">{movePowerLabel(move)}</span>
							</button>
							<span class="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold {typeChipClass(move.type)}">{move.type}</span>
							<button
								type="button"
								class="shrink-0 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
								onclick={() => removeMove(position)}
								aria-label="Remove {move.name}"
							>
								<X class="size-3" />
							</button>
						</div>
					{:else}
						<button
							type="button"
							onclick={() => (moveDialog = position)}
							class="flex w-full items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-400 transition-colors hover:border-slate-400 hover:text-slate-600 dark:border-slate-700 dark:text-slate-500 dark:hover:border-slate-600 dark:hover:text-slate-300"
						>
							<Plus class="size-3" /> Add move
						</button>
					{/if}
				{/each}
			</div>
		</div>

		{#if slot.item}
			<p class="mt-2 truncate text-[10px] text-slate-400 dark:text-slate-500">
				Item: {getItemName(slot.item) ?? slot.item}
			</p>
		{/if}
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
