<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	onMount(() => {
		void goto(`/gen/${page.params.gen}/oak?tab=unown`, { replaceState: true });
	});
</script>

<svelte:head>
	<title>Unown Dex — 100% Pokémon</title>
</svelte:head>

<div class="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
	Opening the Unown Dex…
</div>
