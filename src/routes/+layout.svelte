<script lang="ts">
	import '../app.css';
	import '@fontsource-variable/inter';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import {
		BookOpen,
		History,
		LayoutDashboard,
		Moon,
		PencilLine,
		Settings,
		Swords,
		Sun
	} from '@lucide/svelte';
	import ConfirmHost from '#lib/components/ConfirmHost.svelte';
	import SettingsModal from '#lib/components/SettingsModal.svelte';
	import ToastHost from '#lib/components/ToastHost.svelte';
	import { tracker } from '#lib/data/store.svelte';
	import { sync } from '#lib/sync/state.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import {
		nextThemeMode,
		readThemeMode,
		themeIsDark,
		themeModeLabel,
		themeStorageValue,
		THEME_KEY,
		type ThemeMode
	} from '#lib/ui/theme';

	let { children }: LayoutProps = $props();

	let themeMode = $state<ThemeMode>('auto');
	let systemDark = $state(false);
	let dark = $derived(themeIsDark(themeMode, systemDark));
	let themeLabel = $derived(themeModeLabel(themeMode));
	let nextThemeLabel = $derived(themeModeLabel(nextThemeMode(themeMode)));

	function applyTheme(mode: ThemeMode = themeMode, system = systemDark) {
		document.documentElement.classList.toggle('dark', themeIsDark(mode, system));
	}

	onMount(() => {
		void tracker.init().then(() => sync.init());
		if (location.hash.startsWith('#sync=')) ui.openSettings();
		themeMode = readThemeMode(localStorage.getItem(THEME_KEY));

		const media = window.matchMedia('(prefers-color-scheme: dark)');
		systemDark = media.matches;
		applyTheme(themeMode, systemDark);

		function onSystemThemeChange() {
			systemDark = media.matches;
			if (themeMode === 'auto') applyTheme('auto', media.matches);
		}

		function onStorage(event: StorageEvent) {
			if (event.key !== THEME_KEY && event.key !== null) return;
			themeMode = event.key === null ? 'auto' : readThemeMode(event.newValue);
			applyTheme(themeMode, systemDark);
		}

		media.addEventListener('change', onSystemThemeChange);
		window.addEventListener('storage', onStorage);
		return () => {
			media.removeEventListener('change', onSystemThemeChange);
			window.removeEventListener('storage', onStorage);
		};
	});

	function cycleTheme() {
		const next = nextThemeMode(themeMode);
		themeMode = next;
		try {
			const stored = themeStorageValue(next);
			if (stored === null) localStorage.removeItem(THEME_KEY);
			else localStorage.setItem(THEME_KEY, stored);
		} catch {
			/* ignore */
		}
		applyTheme(next, systemDark);
	}

	const nav = [
		{ href: '/', label: 'Dashboard', icon: LayoutDashboard },
		{ href: '/teams', label: 'Teams', icon: Swords },
		{ href: '/changelog', label: 'Changelog', icon: History },
		{ href: '/about', label: 'About', icon: BookOpen }
	];

	function isActive(href: string) {
		return href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>100% Pokémon — Completionism Tracker</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header
		class="sticky top-0 z-40 border-b border-slate-200/80 bg-slate-50/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80"
	>
		<div class="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-3 sm:gap-6 sm:px-4">
			<a href="/" class="group flex items-center gap-2 sm:gap-3" aria-label="100% Pokémon home">
				<svg viewBox="0 0 100 100" class="size-8 shrink-0 drop-shadow-sm" aria-hidden="true">
					<circle cx="50" cy="50" r="45" fill="#f1f5f9" stroke="#0f172a" stroke-width="7" />
					<path d="M5 50a45 45 0 0 1 90 0Z" fill="#ef4444" />
					<line x1="5" y1="50" x2="95" y2="50" stroke="#0f172a" stroke-width="7" />
					<circle cx="50" cy="50" r="15" fill="#f8fafc" stroke="#0f172a" stroke-width="7" />
					<circle cx="50" cy="50" r="6" fill="#f8fafc" stroke="#0f172a" stroke-width="3" />
				</svg>
				<span class="hidden flex-col leading-tight min-[360px]:flex">
					<span class="text-sm font-extrabold tracking-tight whitespace-nowrap sm:text-base"
						><span class="hidden sm:inline">100%&nbsp;</span>Pokémon</span
					>
					<span
						class="hidden text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase sm:block dark:text-slate-400"
						>Completionism Tracker</span
					>
				</span>
			</a>

			<nav class="ml-auto flex items-center gap-1">
				{#each nav as item (item.href)}
					<a
						href={item.href}
						aria-label={item.label}
						class="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors sm:px-3 {isActive(
							item.href
						)
							? 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white'
							: 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white'}"
					>
						<item.icon class="size-4" />
						<span class="hidden sm:inline">{item.label}</span>
					</a>
				{/each}
			</nav>

			<div
				class="ml-1 flex items-center gap-0.5 border-l border-slate-200 pl-1.5 sm:gap-1 sm:pl-2 dark:border-slate-800"
			>
				<button
					type="button"
					onclick={() => ui.toggleEdit()}
					class="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors {ui.editMode
						? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
						: 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white'}"
					aria-pressed={ui.editMode}
					aria-label={ui.editMode ? 'Editing' : 'Edit'}
					title={ui.editMode ? 'Exit edit mode' : 'Enter edit mode'}
				>
					<PencilLine class="size-4" />
					<span class="hidden md:inline">{ui.editMode ? 'Editing' : 'Edit'}</span>
				</button>
				<button
					type="button"
					onclick={() => ui.openSettings()}
					class="relative rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
					aria-label="Settings and data"
					title="Settings and data"
				>
					<Settings class="size-4" />
					{#if sync.pendingDevices.length > 0}
						<span
							class="absolute top-1 right-1 size-2 rounded-full bg-amber-500 ring-2 ring-slate-50 dark:ring-slate-950"
							aria-hidden="true"
						></span>
					{/if}
				</button>
				<button
					type="button"
					onclick={cycleTheme}
					class="rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white"
					aria-label={`Theme: ${themeLabel}`}
					title={`Theme: ${themeLabel} — switch to ${nextThemeLabel}`}
				>
					{#if themeMode === 'auto'}
						<svg
							viewBox="0 0 24 24"
							class="size-4"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<circle cx="12" cy="12" r="9" />
							<path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
						</svg>
					{:else if themeMode === 'dark'}
						<Moon class="size-4" />
					{:else}
						<Sun class="size-4" />
					{/if}
				</button>
			</div>
		</div>

		{#if ui.editMode}
			<div
				class="border-t border-amber-200/70 bg-amber-50/90 px-4 py-1.5 text-center text-[11px] font-medium text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"
			>
				Edit mode — changes only affect this browser. All progress stays local.
			</div>
		{/if}
	</header>

	<main class="mx-auto w-full max-w-6xl flex-1 px-3 py-6 sm:px-4 sm:py-10">
		{@render children()}
	</main>

	<footer class="border-t border-slate-200/80 py-6 dark:border-slate-800/80">
		<div
			class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-1 px-4 text-center text-xs text-slate-500 sm:flex-row sm:text-left dark:text-slate-400"
		>
			<p>All progress is stored only in your browser. Export regularly to keep a backup.</p>
			<p class="font-medium">pkmn.omernaveed.dev</p>
		</div>
	</footer>
</div>

<SettingsModal />
<ConfirmHost />
<ToastHost />
