<script lang="ts">
	import { Download, RotateCcw, Upload } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { overallCounts } from '#lib/data/completion';
	import { formatBytes, downloadBackup, readTextFile } from '#lib/data/io';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnDanger, btnPrimary, btnSecondary } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	let importing = $state(false);

	let counts = $derived(overallCounts(tracker.data));

	function exportNow() {
		downloadBackup(tracker.exportJSON());
		tracker.markExported();
		toast.push('Backup downloaded.');
	}

	async function importFile(event: Event) {
		const inputEl = event.currentTarget as HTMLInputElement;
		const file = inputEl.files?.[0];
		if (!file) return;
		if (tracker.data.generations.length > 0 || tracker.data.changelog.length > 0) {
			const ok = await confirmDialog.ask({
				title: 'Replace current data?',
				message:
					'Importing a backup replaces every generation, checklist item and changelog entry currently stored in this browser.',
				confirmLabel: 'Replace data',
				danger: true
			});
			if (!ok) {
				inputEl.value = '';
				return;
			}
		}
		importing = true;
		try {
			const text = await readTextFile(file);
			const result = tracker.importJSON(text);
			if (result.ok) {
				toast.push('Backup imported — your tracker has been replaced.');
				ui.closeSettings();
				await goto('/');
			} else {
				toast.push(result.error ?? 'Import failed.', 'error');
			}
		} catch {
			toast.push('Could not read that file.', 'error');
		} finally {
			importing = false;
			inputEl.value = '';
		}
	}

	async function resetEverything() {
		const ok = await confirmDialog.ask({
			title: 'Reset all data?',
			message:
				'Every generation, checklist item and changelog entry in this browser will be removed. Export a backup first if you might want it back.',
			confirmLabel: 'Reset everything'
		});
		if (!ok) return;
		tracker.resetAll();
		toast.push('All data cleared.');
		ui.closeSettings();
		await goto('/');
	}
</script>

<Modal open={ui.settingsOpen} title="Settings & data" onclose={() => ui.closeSettings()}>
	<div class="space-y-6">
		<section class="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
			<h3 class="text-sm font-bold">Your data lives in this browser only</h3>
			<p class="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
				There is no account and no server copy. Clearing this site's browser data, using a different
				browser, or losing this device loses your progress — unless you exported a backup.
			</p>
			<dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
				<div class="flex justify-between gap-2">
					<dt class="text-slate-500 dark:text-slate-400">Checklist items</dt>
					<dd class="font-semibold tabular-nums">{counts.total}</dd>
				</div>
				<div class="flex justify-between gap-2">
					<dt class="text-slate-500 dark:text-slate-400">Storage used</dt>
					<dd class="font-semibold tabular-nums">{formatBytes(tracker.storageBytes())}</dd>
				</div>
				<div class="flex justify-between gap-2">
					<dt class="text-slate-500 dark:text-slate-400">Changelog entries</dt>
					<dd class="font-semibold tabular-nums">{tracker.data.changelog.length}</dd>
				</div>
				<div class="flex justify-between gap-2">
					<dt class="text-slate-500 dark:text-slate-400">Last export</dt>
					<dd class="font-semibold tabular-nums">{tracker.lastExportedAt ?? 'never'}</dd>
				</div>
			</dl>
		</section>

		<section class="space-y-2">
			<h3 class="text-sm font-bold">Backup</h3>
			<div class="flex flex-wrap gap-2">
				<button type="button" class={btnPrimary} onclick={exportNow}>
					<Download class="size-4" /> Export backup
				</button>
				<label class="{btnSecondary} cursor-pointer">
					<Upload class="size-4" />
					{importing ? 'Importing…' : 'Import backup'}
					<input type="file" accept="application/json,.json" class="hidden" onchange={importFile} />
				</label>
			</div>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				Importing replaces everything currently stored in this browser. The backup file is the same
				format as the app's internal data.
			</p>
		</section>

		<section class="space-y-2">
			<h3 class="text-sm font-bold">Danger zone</h3>
			<button type="button" class={btnDanger} onclick={resetEverything}>
				<RotateCcw class="size-4" /> Reset everything
			</button>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				Starts over with an empty tracker. Data schema version {tracker.data.schemaVersion}.
			</p>
		</section>
	</div>
</Modal>
