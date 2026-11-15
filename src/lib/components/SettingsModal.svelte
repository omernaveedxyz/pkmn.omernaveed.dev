<script lang="ts">
	import { Download, RotateCcw, Sparkles, Upload } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { buildBackupZip, readBackupFile } from '#lib/data/backup';
	import { overallCounts } from '#lib/data/completion';
	import { todayISO } from '#lib/data/dates';
	import { downloadBackup, downloadBlob, formatBytes } from '#lib/data/io';
	import { tracker } from '#lib/data/store.svelte';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { ui } from '#lib/ui/state.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnDanger, btnPrimary, btnSecondary } from '#lib/ui/classes';
	import Modal from './Modal.svelte';

	let importing = $state(false);
	let exporting = $state(false);
	let optimizing = $state(false);

	let counts = $derived(overallCounts(tracker.data));
	let memoryStats = $derived.by(() => {
		let count = 0;
		let bytes = 0;
		for (const generation of tracker.data.generations) {
			for (const game of generation.games) {
				for (const memory of game.memories) {
					count += 1;
					bytes += memory.sizeBytes ?? 0;
				}
			}
		}
		return { count, bytes };
	});

	async function exportNow() {
		exporting = true;
		try {
			const { blob, mediaCount } = await buildBackupZip(tracker.data);
			downloadBlob(blob, `pkmn-tracker-${todayISO()}.zip`);
			tracker.markExported();
			toast.push(
				mediaCount > 0
					? `Backup downloaded with ${mediaCount} image${mediaCount === 1 ? '' : 's'}.`
					: 'Backup downloaded.'
			);
		} catch {
			toast.push('Could not build the backup.', 'error');
		} finally {
			exporting = false;
		}
	}

	function exportDataOnly() {
		downloadBackup(tracker.exportJSON());
		tracker.markExported();
		toast.push('Data-only backup downloaded (images not included).');
	}

	async function optimizeStoredImages() {
		const ok = await confirmDialog.ask({
			title: 'Optimize stored images?',
			message:
				'Every stored image is re-encoded at 1280px WebP. This can take a moment, slightly reduces quality, and cannot be undone.',
			confirmLabel: 'Optimize images'
		});
		if (!ok) return;
		optimizing = true;
		try {
			const result = await tracker.optimizeImages();
			const saved = Math.max(0, result.before - result.after);
			toast.push(
				result.changed > 0
					? `Optimized ${result.changed} image${result.changed === 1 ? '' : 's'}, saving ${formatBytes(saved)}.`
					: 'Images are already optimized.'
			);
		} catch {
			toast.push('Could not optimize the images.', 'error');
		} finally {
			optimizing = false;
		}
	}

	async function importFile(event: Event) {
		const inputEl = event.currentTarget as HTMLInputElement;
		const file = inputEl.files?.[0];
		if (!file) return;
		if (tracker.data.generations.length > 0 || tracker.data.changelog.length > 0) {
			const ok = await confirmDialog.ask({
				title: 'Replace current data?',
				message:
					'Importing a backup replaces every generation, checklist item, changelog entry and memory image currently stored in this browser.',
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
			const contents = await readBackupFile(file);
			const result = await tracker.importBackupJSON(contents.dataJson, contents.media);
			if (!result.ok) {
				toast.push(result.error ?? 'Import failed.', 'error');
				return;
			}
			let message = 'Backup imported — your tracker has been replaced.';
			if (result.mediaError) {
				message += ' The images could not be restored.';
			} else if (result.restoredImages && result.restoredImages > 0) {
				message += ` ${result.restoredImages} image${result.restoredImages === 1 ? '' : 's'} restored.`;
			} else if (result.restoredImages === null) {
				message += ' No images were included in this backup.';
			}
			toast.push(message);
			ui.closeSettings();
			await goto('/');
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
				'Every generation, checklist item, changelog entry and memory image in this browser will be removed. Export a backup first if you might want it back.',
			confirmLabel: 'Reset everything'
		});
		if (!ok) return;
		await tracker.resetAll();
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
					<dt class="text-slate-500 dark:text-slate-400">Memories</dt>
					<dd class="font-semibold tabular-nums">
						{memoryStats.count}
						{#if memoryStats.bytes > 0}
							· {formatBytes(memoryStats.bytes)}
						{/if}
					</dd>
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
				<button type="button" class={btnPrimary} onclick={exportNow} disabled={exporting}>
					<Download class="size-4" /> {exporting ? 'Exporting…' : 'Export backup (zip)'}
				</button>
				<button
					type="button"
					class={btnSecondary}
					onclick={exportDataOnly}
					disabled={exporting}
				>
					Export data only (JSON)
				</button>
				<label class="{btnSecondary} cursor-pointer">
					<Upload class="size-4" />
					{importing ? 'Importing…' : 'Import backup'}
					<input
						type="file"
						accept=".zip,application/zip,.json,application/json"
						class="hidden"
						onchange={importFile}
					/>
				</label>
			</div>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				Full backups are <span class="font-semibold">.zip</span> archives containing the tracker JSON
				plus your image files (much smaller than embedding them in JSON). Data-only is a small JSON
				file without images. Importing either replaces what is stored in this browser.
			</p>
		</section>

		<section class="space-y-2">
			<h3 class="text-sm font-bold">Image storage</h3>
			<button
				type="button"
				class={btnSecondary}
				onclick={optimizeStoredImages}
				disabled={optimizing}
			>
				<Sparkles class="size-4" /> {optimizing ? 'Optimizing…' : 'Optimize stored images'}
			</button>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				New uploads are resized to 1280px WebP. This re-encodes existing images and keeps whichever
				version is smaller, which can noticeably shrink backups. Quality may drop slightly.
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
