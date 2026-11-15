<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Game, GameIcon as GameIconData } from '#lib/types';
	import { formatPlaytime, parsePlaytime } from '#lib/data/dates';
	import { uid } from '#lib/data/ids';
	import { compressImage, saveImage } from '#lib/data/media';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnPrimary, btnSecondary, input, label as labelClass } from '#lib/ui/classes';
	import GameIcon from './GameIcon.svelte';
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
			icon?: GameIconData;
		}) => void;
	}

	let { game, onclose, onsubmit }: Props = $props();

	let title = $state(game?.title ?? '');
	let role = $state(game?.role ?? 'Traditional playthrough');
	let language = $state(game?.language ?? 'ENG');
	let goal = $state(game?.goal ?? '');
	let goalUrl = $state(game?.goalUrl ?? '');
	let playtime = $state(formatPlaytime(game?.totalPlaytime ?? null) ?? '');
	let iconUrl = $state(game?.icon?.kind === 'url' ? game.icon.value : '');
	let iconFile = $state<File | null>(null);
	let iconPreview = $state<string | null>(null);
	let removeIcon = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);
	let error = $state('');
	let busy = $state(false);

	const roleSuggestions = [
		'Traditional playthrough',
		'Professor Oak Co-Op (main)',
		'Professor Oak Co-Op (side)',
		'Nuzlocke',
		'Casual playthrough',
		'Extra'
	];

	onDestroy(() => {
		if (iconPreview) URL.revokeObjectURL(iconPreview);
	});

	function resolveIconUrl(value: string): string | null {
		const trimmed = value.trim();
		if (!trimmed) return null;
		if (/^\d+$/.test(trimmed)) {
			return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${trimmed}.png`;
		}
		try {
			const url = new URL(trimmed);
			if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'data:') {
				return trimmed;
			}
			return null;
		} catch {
			return null;
		}
	}

	function clearIconFile() {
		iconFile = null;
		if (iconPreview) URL.revokeObjectURL(iconPreview);
		iconPreview = null;
		if (fileInput) fileInput.value = '';
	}

	function chooseIcon(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		iconFile = target.files?.[0] ?? null;
		if (iconPreview) URL.revokeObjectURL(iconPreview);
		iconPreview = iconFile ? URL.createObjectURL(iconFile) : null;
		if (iconFile) {
			iconUrl = '';
			removeIcon = false;
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		error = '';

		let totalPlaytime: number | undefined;
		if (playtime.trim()) {
			const parsed = parsePlaytime(playtime);
			if (parsed === null) {
				error = 'Could not read the playtime. Try "50H 18M" or "3018" (minutes).';
				return;
			}
			totalPlaytime = parsed;
		}

		let icon: GameIconData | undefined = game?.icon;
		if (removeIcon) icon = undefined;

		if (iconFile) {
			busy = true;
			try {
				const id = uid();
				const image = await compressImage(iconFile, 512, 0.85);
				const storage = await saveImage(id, image.blob);
				icon = { kind: 'media', value: id };
				if (storage === 'volatile') {
					toast.push(
						'Icon saved for this session only — this browser blocked permanent image storage.',
						'info',
						12000
					);
				}
			} catch {
				toast.push('Could not save the icon image.', 'error');
				busy = false;
				return;
			}
			busy = false;
		} else if (iconUrl.trim()) {
			const resolved = resolveIconUrl(iconUrl);
			if (!resolved) {
				error = 'Enter an image URL or a Pokédex number.';
				return;
			}
			icon = { kind: 'url', value: resolved };
		}

		onsubmit({
			title: title.trim() || 'Untitled game',
			role: role.trim() || 'Traditional playthrough',
			language: language.trim().toUpperCase() || 'ENG',
			goal: goal.trim(),
			goalUrl: goalUrl.trim() || undefined,
			totalPlaytime,
			icon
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

		<fieldset class="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
			<legend class="px-1 text-xs font-semibold text-slate-600 dark:text-slate-400">Icon</legend>
			<div class="flex items-center gap-3">
				{#if removeIcon}
					<div
						class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800"
					>
						🎮
					</div>
				{:else if iconPreview}
					<img src={iconPreview} alt="Icon preview" class="size-10 shrink-0 rounded-xl object-cover" />
				{:else if iconUrl.trim() && resolveIconUrl(iconUrl)}
					<img
						src={resolveIconUrl(iconUrl) ?? ''}
						alt="Icon preview"
						class="size-10 shrink-0 rounded-xl object-cover"
					/>
				{:else if game}
					<GameIcon {game} sizeClass="size-10" />
				{:else}
					<div
						class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800"
					>
						🎮
					</div>
				{/if}
				<p class="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
					Customise the image shown for this game. Leave both options blank to keep the automatic
					mascot sprite.
				</p>
			</div>

			<div class="mt-3 grid gap-3 sm:grid-cols-2">
				<div>
					<label class={labelClass} for="game-icon-url">Image URL or Pokédex number</label>
					<input
						id="game-icon-url"
						class="{input} mt-1"
						bind:value={iconUrl}
						oninput={() => {
							if (iconFile) clearIconFile();
							removeIcon = false;
						}}
						disabled={removeIcon}
						placeholder="e.g. 25 or https://…/icon.png"
					/>
				</div>
				<div>
					<label class={labelClass} for="game-icon-file">…or upload an image</label>
					<input
						id="game-icon-file"
						bind:this={fileInput}
						type="file"
						accept="image/*"
						disabled={removeIcon}
						class="{input} mt-1 cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white dark:file:bg-white dark:file:text-slate-900"
						onchange={chooseIcon}
					/>
				</div>
			</div>

			{#if game?.icon}
				<label class="mt-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
					<input
						type="checkbox"
						bind:checked={removeIcon}
						onchange={() => {
							if (removeIcon) {
								iconUrl = '';
								clearIconFile();
							}
						}}
					/>
					Remove custom icon and use the automatic mascot
				</label>
			{/if}
		</fieldset>

		{#if error}
			<p class="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
		{/if}
	</form>
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={onclose} disabled={busy}>Cancel</button>
		<button type="submit" form="game-form" class={btnPrimary} disabled={busy}>
			{busy ? 'Saving…' : game ? 'Save changes' : 'Add game'}
		</button>
	{/snippet}
</Modal>
