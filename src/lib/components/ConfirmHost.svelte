<script lang="ts">
	import Modal from './Modal.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { btnDanger, btnPrimary, btnSecondary } from '#lib/ui/classes';
</script>

<Modal
	open={confirmDialog.state.open}
	title={confirmDialog.state.title}
	onclose={() => confirmDialog.respond(false)}
	width="max-w-md"
>
	{#if confirmDialog.state.message}
		<p class="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
			{confirmDialog.state.message}
		</p>
	{/if}
	{#snippet footer()}
		<button type="button" class={btnSecondary} onclick={() => confirmDialog.respond(false)}>
			Cancel
		</button>
		<button
			type="button"
			class={confirmDialog.state.danger ? btnDanger : btnPrimary}
			onclick={() => confirmDialog.respond(true)}
		>
			{confirmDialog.state.confirmLabel}
		</button>
	{/snippet}
</Modal>
