<script lang="ts">
	import type { Game } from '#lib/types';
	import { loadImage } from '#lib/data/media';
	import { gameSprite } from '#lib/ui/accents';

	interface Props {
		game: Game;
		sizeClass?: string;
	}

	let { game, sizeClass = 'size-12' }: Props = $props();

	let mediaUrl = $state<string | null>(null);
	let loading = $state(false);

	let autoSprite = $derived(gameSprite(game.title));

	$effect(() => {
		const icon = game.icon;
		let cancelled = false;
		let created: string | null = null;

		if (icon?.kind === 'media') {
			loading = true;
			mediaUrl = null;
			loadImage(icon.value)
				.then((blob) => {
					if (cancelled) return;
					if (blob) {
						created = URL.createObjectURL(blob);
						mediaUrl = created;
					}
					loading = false;
				})
				.catch(() => {
					if (!cancelled) loading = false;
				});
		} else {
			loading = false;
			mediaUrl = null;
		}

		return () => {
			cancelled = true;
			if (created) URL.revokeObjectURL(created);
		};
	});
</script>

{#if game.icon?.kind === 'url'}
	<img
		src={game.icon.value}
		alt=""
		class="{sizeClass} shrink-0 rounded-xl object-cover"
		loading="lazy"
	/>
{:else if mediaUrl}
	<img src={mediaUrl} alt="" class="{sizeClass} shrink-0 rounded-xl object-cover" loading="lazy" />
{:else if loading}
	<div class="{sizeClass} shrink-0 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"></div>
{:else if autoSprite}
	<img src={autoSprite} alt="" class="{sizeClass} shrink-0 [image-rendering:pixelated]" loading="lazy" />
{:else}
	<div
		class="{sizeClass} flex shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800"
	>
		🎮
	</div>
{/if}
