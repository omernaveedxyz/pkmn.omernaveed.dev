<script lang="ts">
	import { onMount } from 'svelte';
	import { Check, Copy, Loader2, Plus, RefreshCw, Smartphone, Trash2, WifiOff } from '@lucide/svelte';
	import QRCode from 'qrcode';
	import { tracker } from '#lib/data/store.svelte';
	import { sync } from '#lib/sync/state.svelte';
	import type { SyncDeviceView } from '#lib/sync/types';
	import { confirmDialog } from '#lib/ui/confirm.svelte';
	import { toast } from '#lib/ui/toast.svelte';
	import { btnDanger, btnPrimary, btnSecondary, input } from '#lib/ui/classes';

	let pairInput = $state('');
	let qrDataUrl = $state<string | null>(null);
	let copyLabel = $state('Copy link');

	$effect(() => {
		const url = sync.pairingUrl;
		let cancelled = false;
		if (!url) {
			qrDataUrl = null;
			return;
		}
		QRCode.toDataURL(url, { width: 220, margin: 1 })
			.then((data) => {
				if (!cancelled) qrDataUrl = data;
			})
			.catch(() => {
				if (!cancelled) qrDataUrl = null;
			});
		return () => {
			cancelled = true;
		};
	});

	onMount(() => {
		if (location.hash.startsWith('#sync=')) pairInput = location.hash.slice(1);
	});

	let statusLabel = $derived.by(() => {
		if (sync.status === 'syncing') return 'Syncing…';
		if (sync.status === 'offline') return 'Offline';
		if (sync.status === 'error') return 'Sync error';
		return 'Up to date';
	});

	function formatSeen(value?: string): string {
		if (!value) return 'not yet synced';
		const diff = Date.now() - Date.parse(value);
		if (diff < 60_000) return 'active just now';
		if (diff < 3_600_000) return `active ${Math.floor(diff / 60_000)}m ago`;
		if (diff < 86_400_000) return `active ${Math.floor(diff / 3_600_000)}h ago`;
		return `active ${new Date(value).toLocaleDateString()}`;
	}

	function formatRequested(value: string): string {
		const diff = Math.max(0, Date.now() - Date.parse(value));
		if (diff < 60_000) return 'just now';
		if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
		if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
		return new Date(value).toLocaleDateString();
	}

	function formatSyncTime(value: string | null): string {
		if (!value) return 'never';
		return new Date(value).toLocaleString();
	}

	async function setup() {
		try {
			await sync.setupSync();
		} catch {
			/* status/error is shown in the panel */
		}
	}

	async function pair() {
		if (!pairInput.trim()) return;
		const hasLocalData =
			tracker.data.generations.length > 0 || tracker.data.changelog.length > 0;
		if (hasLocalData) {
			const ok = await confirmDialog.ask({
				title: 'Replace local tracker data?',
				message:
					'This device already has tracker data. Pairing adopts the synced copy and replaces what is stored here. Export a backup first if you need the local copy.',
				confirmLabel: 'Replace and pair',
				danger: true
			});
			if (!ok) return;
		}
		await sync.pairDevice(pairInput, hasLocalData);
	}

	async function rotate() {
		try {
			await sync.rotatePairingCode();
		} catch {
			/* status/error is shown in the panel */
		}
	}

	async function copyPairing() {
		if (!sync.pairingUrl) return;
		try {
			await navigator.clipboard.writeText(sync.pairingUrl);
			copyLabel = 'Copied';
			toast.push('Pairing link copied.');
			setTimeout(() => (copyLabel = 'Copy link'), 1800);
		} catch {
			toast.push('Could not copy the pairing link.', 'error');
		}
	}

	async function approve(device: SyncDeviceView) {
		try {
			await sync.approveDevice(device.id);
		} catch {
			/* status/error is shown in the panel */
		}
	}

	async function remove(device: SyncDeviceView) {
		const ok = await confirmDialog.ask({
			title: `Remove ${device.name}?`,
			message:
				'That device will stop syncing and lose cloud access. Its local copy of the tracker stays on the device.',
			confirmLabel: 'Remove device'
		});
		if (!ok) return;
		try {
			await sync.removeDevice(device.id);
			toast.push(`${device.name} removed from sync.`);
		} catch {
			/* status/error is shown in the panel */
		}
	}

	async function disable() {
		const ok = await confirmDialog.ask({
			title: 'Disable sync on this device?',
			message:
				'Your tracker data stays on this device. Other devices keep syncing with each other; this device stops syncing.',
			confirmLabel: 'Disable sync'
		});
		if (!ok) return;
		await sync.disableSync();
		toast.push('Sync disabled on this device.');
	}
</script>

<section class="space-y-3">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h3 class="text-sm font-bold">Sync across devices</h3>
		{#if sync.config}
			<span class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
				{#if sync.status === 'syncing'}
					<Loader2 class="size-3 animate-spin" />
				{:else if sync.status === 'offline'}
					<WifiOff class="size-3" />
				{:else}
					<span class="size-1.5 rounded-full bg-emerald-500"></span>
				{/if}
				{statusLabel}
			</span>
		{/if}
	</div>

	{#if !sync.config}
		<p class="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
			Keep this tracker in sync between your devices with end-to-end encryption. Your data still
			lives locally and works offline; the cloud only stores encrypted snapshots.
		</p>
		<div class="flex flex-wrap gap-2">
			<button type="button" class={btnPrimary} onclick={setup} disabled={sync.busy}>
				<Plus class="size-4" /> {sync.busy ? 'Setting up…' : 'Set up sync on this device'}
			</button>
		</div>

		<div class="rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
			<p class="text-xs font-semibold">Already have sync on another device?</p>
			<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
				Enter the pairing link or code shown there. The existing device must approve this one before
				it can sync.
			</p>
			<div class="mt-2 flex flex-col gap-2 sm:flex-row">
				<input
					class="{input} min-w-0 flex-1"
					bind:value={pairInput}
					placeholder="Paste pairing link or group code"
					aria-label="Pairing link or code"
				/>
				<button
					type="button"
					class={btnSecondary}
					onclick={pair}
					disabled={sync.busy || !pairInput.trim()}
				>
					<Smartphone class="size-4" /> Pair device
				</button>
			</div>
			{#if sync.pairingState === 'waiting'}
				<div class="mt-2 flex items-center gap-2 text-[11px] text-sky-700 dark:text-sky-300">
					<Loader2 class="size-3 animate-spin" />
					{sync.pairingMessage}
					<button type="button" class="underline" onclick={() => sync.cancelPairing()}>Cancel</button>
				</div>
			{:else if sync.pairingState === 'error'}
				<p class="mt-2 text-[11px] text-rose-600 dark:text-rose-400">{sync.pairingMessage}</p>
			{/if}
		</div>
	{:else}
		<div class="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/60">
			<div class="flex flex-wrap items-start justify-between gap-2">
				<div>
					<p class="text-xs font-semibold">{sync.config.deviceName}</p>
					<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
						Last synced {formatSyncTime(sync.lastSyncedAt)}
					</p>
					{#if sync.error}
						<p class="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{sync.error}</p>
					{/if}
				</div>
				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						class={btnSecondary}
						onclick={() => void sync.syncNow()}
						disabled={sync.busy || sync.status === 'offline'}
					>
						<RefreshCw class="size-4" /> Sync now
					</button>
					<button type="button" class={btnDanger} onclick={disable}>
						Disable sync
					</button>
				</div>
			</div>
		</div>

		{#if sync.pendingDevices.length > 0}
			<div class="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
				<h4 class="text-xs font-bold text-amber-900 dark:text-amber-200">Waiting for approval</h4>
				<p class="mt-1 text-[11px] text-amber-800/80 dark:text-amber-200/80">
					These devices entered a pairing code. Approve only devices you recognise.
				</p>
				<div class="mt-2 space-y-2">
					{#each sync.pendingDevices as device (device.id)}
						<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 p-2 dark:bg-slate-900/60">
							<div class="min-w-0">
								<p class="truncate text-xs font-semibold">{device.name}</p>
								<p class="font-mono text-[10px] text-slate-500 dark:text-slate-400">{device.id.slice(0, 8)} · requested {formatRequested(device.addedAt)}</p>
							</div>
							<div class="flex gap-2">
								<button type="button" class={btnPrimary} onclick={() => approve(device)} disabled={sync.busy}>
									<Check class="size-3.5" /> Approve
								</button>
								<button type="button" class={btnSecondary} onclick={() => remove(device)} disabled={sync.busy}>
									Deny
								</button>
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<div class="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h4 class="text-xs font-bold">Pair another device</h4>
					<p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
						Scan the QR code or copy the link. It expires after 10 minutes; rotating it does not
						remove devices that already sync.
					</p>
				</div>
				<button type="button" class={btnSecondary} onclick={rotate} disabled={sync.busy}>
					<RefreshCw class="size-4" /> {sync.pairingCode ? 'Rotate code' : 'Generate code'}
				</button>
			</div>

			{#if sync.pairingUrl}
				<div class="mt-3 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
					{#if qrDataUrl}
						<img src={qrDataUrl} alt="Pairing QR code" class="size-40 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700" />
					{/if}
					<div class="min-w-0 flex-1 space-y-2">
						<p class="break-all rounded-lg bg-slate-50 px-2 py-1.5 font-mono text-[10px] text-slate-600 dark:bg-slate-950/60 dark:text-slate-300">
							{sync.pairingUrl}
						</p>
						<button type="button" class={btnSecondary} onclick={copyPairing}>
							<Copy class="size-4" /> {copyLabel}
						</button>
						{#if sync.pairingCode}
							<p class="text-[10px] text-slate-500 dark:text-slate-400">
								Valid until {new Date(sync.pairingCode.expiresAt).toLocaleTimeString()}
							</p>
						{/if}
					</div>
				</div>
			{/if}
		</div>

		<div class="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
			<h4 class="text-xs font-bold">Synced devices</h4>
			<div class="mt-2 space-y-2">
				{#each sync.approvedDevices as device (device.id)}
					<div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-950/60">
						<div class="min-w-0">
							<p class="truncate text-xs font-semibold">
								{device.name}
								{#if device.isCurrent}
									<span class="ml-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">this device</span>
								{/if}
							</p>
							<p class="font-mono text-[10px] text-slate-500 dark:text-slate-400">{device.id.slice(0, 8)} · {formatSeen(device.lastSeenAt)}</p>
						</div>
						{#if !device.isCurrent}
							<button type="button" class={btnDanger} onclick={() => remove(device)} disabled={sync.busy}>
								<Trash2 class="size-3.5" /> Remove
							</button>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{/if}
</section>
