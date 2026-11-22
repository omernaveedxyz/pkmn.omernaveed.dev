import { toast } from '#lib/ui/toast.svelte';
import { mediaIds } from '#lib/data/backup';
import { loadImage, saveImage } from '#lib/data/media';
import { tracker } from '#lib/data/store.svelte';
import {
	approveDevice as approveDeviceApi,
	createGroup,
	fetchDoc,
	fetchImage,
	fetchImages,
	fetchManifest,
	joinGroup,
	liveSocketUrl,
	pushDoc,
	pushImage,
	removeDevice as removeDeviceApi,
	rotateCode as rotateCodeApi,
	SyncApiError
} from './api';
import {
	decryptBinary,
	encryptBinary,
	fromBase64,
	generatePairingCode,
	generateSigningKeys,
	generateWrappingKeys,
	randomGroupKey,
	randomId,
	sha256Base64Url,
	toBase64,
	unwrapGroupKey,
	wrapGroupKey
} from './crypto';
import { clearSyncConfig, loadSyncConfig, saveSyncConfig } from './local';
import type {
	SyncConfig,
	SyncDeviceView,
	SyncManifest,
	SyncPairingCode,
	SyncStatus
} from './types';

const LAST_SYNC_KEY = 'pkmn-sync-last';
const PAIRING_WINDOW = 10 * 60 * 1000;

function detectDeviceName(): string {
	const ua = navigator.userAgent;
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /Chrome\//.test(ua)
			? 'Chrome'
			: /Firefox\//.test(ua)
				? 'Firefox'
				: /Safari\//.test(ua)
					? 'Safari'
					: 'Browser';
	const os = /iPhone|iPad|iPod/.test(ua)
		? 'iOS'
		: /Android/.test(ua)
			? 'Android'
			: /Mac OS X/.test(ua)
				? 'macOS'
				: /Windows/.test(ua)
					? 'Windows'
					: /Linux/.test(ua)
						? 'Linux'
						: 'Device';
	return `${browser} on ${os}`;
}

function parsePairingInput(input: string): { groupId: string; code: string } | null {
	const trimmed = input.trim();
	let value = trimmed;
	if (trimmed.includes('://') || trimmed.startsWith('/')) {
		try {
			const url = new URL(trimmed, location.href);
			value = url.hash.replace(/^#/, '') || url.searchParams.get('sync') || '';
		} catch {
			return null;
		}
	}
	if (value.startsWith('sync=')) value = value.slice(5);
	const [groupId, code] = value.split('.');
	if (!groupId || !code) return null;
	return { groupId, code };
}

interface PendingPairing {
	groupId: string;
	code: string;
	deviceId: string;
	deviceName: string;
	signingPrivateKey: JsonWebKey;
	signingPublicKey: JsonWebKey;
	wrappingPrivateKey: JsonWebKey;
	wrappingPublicKey: JsonWebKey;
	replaceLocal: boolean;
	cancelled: boolean;
}

class SyncStore {
	config = $state<SyncConfig | null>(null);
	manifest = $state<SyncManifest | null>(null);
	status = $state<SyncStatus>('idle');
	lastSyncedAt = $state<string | null>(null);
	error = $state<string | null>(null);
	pairingCode = $state<SyncPairingCode | null>(null);
	pairingState = $state<'idle' | 'waiting' | 'error'>('idle');
	pairingMessage = $state('');
	busy = $state(false);
	initialized = $state(false);

	private docVersion = 0;
	private lastPushedHash = '';
	private backgroundStarted = false;
	private localChangeTimer: ReturnType<typeof setTimeout> | null = null;
	private fullSyncTimer: ReturnType<typeof setTimeout> | null = null;
	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private unsubscribeDoc: (() => void) | null = null;
	private pendingPairing: PendingPairing | null = null;
	private pairingPoll: ReturnType<typeof setInterval> | null = null;
	private notifiedPending = new Set<string>();
	private liveSocket: WebSocket | null = null;
	private liveReconnectTimer: ReturnType<typeof setTimeout> | null = null;
	private liveRetry = 0;

	devices = $derived<SyncDeviceView[]>(
		(this.manifest?.devices ?? []).map((device) => ({
			...device,
			isCurrent: device.id === this.config?.deviceId
		}))
	);
	pendingDevices = $derived(this.devices.filter((device) => device.status === 'pending'));
	approvedDevices = $derived(this.devices.filter((device) => device.status === 'approved'));
	pairingUrl = $derived.by(() => {
		if (!this.pairingCode || !this.config) return null;
		return `${location.origin}/#sync=${this.config.groupId}.${this.pairingCode.code}`;
	});

	async init(): Promise<void> {
		if (this.initialized) return;
		this.initialized = true;
		this.lastSyncedAt = localStorage.getItem(LAST_SYNC_KEY);
		this.unsubscribeDoc = tracker.onLocalDocChange(() => this.scheduleSync());
		const config = await loadSyncConfig();
		if (config) {
			this.config = config;
			this.startBackground();
			void this.syncNow();
		}
	}

	async setupSync(): Promise<void> {
		let generatedCode: SyncPairingCode | null = null;
		await this.runExclusive(async () => {
			const groupId = randomId(16);
			const deviceId = randomId(16);
			const deviceName = detectDeviceName();
			const [signing, wrapping] = await Promise.all([
				generateSigningKeys(),
				generateWrappingKeys()
			]);
			const groupKey = randomGroupKey();
			const code = generatePairingCode();
			const codeHash = await sha256Base64Url(code);
			const codeExpiresAt = new Date(Date.now() + PAIRING_WINDOW).toISOString();
			const now = new Date().toISOString();
			const manifest: SyncManifest = {
				groupId,
				version: 1,
				createdAt: now,
				codeHash,
				codeExpiresAt,
				devices: [
					{
						id: deviceId,
						name: deviceName,
						status: 'approved',
						signingPublicKey: signing.publicKey,
						wrappingPublicKey: wrapping.publicKey,
						addedAt: now,
						approvedAt: now,
						approvedBy: deviceId
					}
				]
			};
			const rawDoc = await tracker.docBinary();
			const encryptedDoc = await encryptBinary(groupKey, rawDoc);
			const created = await createGroup(groupId, manifest, {
				version: 1,
				iv: toBase64(encryptedDoc.subarray(0, 12)),
				ciphertext: toBase64(encryptedDoc.subarray(12))
			});
			const config: SyncConfig = {
				groupId,
				deviceId,
				deviceName,
				groupKey,
				signingPrivateKey: signing.privateKey,
				signingPublicKey: signing.publicKey,
				wrappingPrivateKey: wrapping.privateKey,
				wrappingPublicKey: wrapping.publicKey
			};
			await saveSyncConfig(config);
			this.config = config;
			this.manifest = created;
			this.docVersion = 1;
			this.lastPushedHash = await sha256Base64Url(rawDoc);
			generatedCode = { code, expiresAt: codeExpiresAt };
			this.startBackground();
		});
		// The initial encrypted document is part of the group creation request, so
		// the pairing link is safe to show as soon as creation succeeds.
		this.pairingCode = generatedCode;
		this.scheduleFullSync();
		toast.push('Sync enabled. Pair another device from Settings.', 'success', 8000);
	}

	async pairDevice(input: string, replaceLocal = false): Promise<void> {
		const parsed = parsePairingInput(input);
		if (!parsed) {
			this.pairingState = 'error';
			this.pairingMessage = 'Enter a pairing link or the group code from another device.';
			return;
		}
		this.pairingState = 'waiting';
		this.pairingMessage = 'Waiting for an existing device to approve this one…';
		const deviceId = randomId(16);
		const deviceName = detectDeviceName();
		const [signing, wrapping] = await Promise.all([
			generateSigningKeys(),
			generateWrappingKeys()
		]);
		const pending: PendingPairing = {
			groupId: parsed.groupId,
			code: parsed.code,
			deviceId,
			deviceName,
			signingPrivateKey: signing.privateKey,
			signingPublicKey: signing.publicKey,
			wrappingPrivateKey: wrapping.privateKey,
			wrappingPublicKey: wrapping.publicKey,
			replaceLocal,
			cancelled: false
		};
		this.cancelPairingPoll();
		this.pendingPairing = pending;
		try {
			await joinGroup(parsed.groupId, parsed.code, {
				id: deviceId,
				name: deviceName,
				signingPublicKey: signing.publicKey,
				wrappingPublicKey: wrapping.publicKey
			});
		} catch (error) {
			this.pairingState = 'error';
			this.pairingMessage = error instanceof Error ? error.message : 'Could not join this sync group.';
			this.pendingPairing = null;
			return;
		}

		this.pairingPoll = setInterval(() => {
			void this.checkPairingApproval();
		}, 150);
		void this.checkPairingApproval();
	}

	cancelPairing(): void {
		if (this.pendingPairing) this.pendingPairing.cancelled = true;
		this.pendingPairing = null;
		this.cancelPairingPoll();
		this.pairingState = 'idle';
		this.pairingMessage = '';
	}

	private cancelPairingPoll(): void {
		if (this.pairingPoll) clearInterval(this.pairingPoll);
		this.pairingPoll = null;
	}

	private async checkPairingApproval(): Promise<void> {
		const pending = this.pendingPairing;
		if (!pending || pending.cancelled) return;
		try {
			const manifest = await fetchManifest({
				groupId: pending.groupId,
				deviceId: pending.deviceId,
				deviceName: pending.deviceName,
				groupKey: '',
				signingPrivateKey: pending.signingPrivateKey,
				signingPublicKey: pending.signingPublicKey,
				wrappingPrivateKey: pending.wrappingPrivateKey,
				wrappingPublicKey: pending.wrappingPublicKey
			});
			const self = manifest.devices.find((device) => device.id === pending.deviceId);
			if (!self || self.status !== 'approved' || !self.wrappedKey) return;
			const approver = manifest.devices.find(
				(device) => device.id === self.wrappedKey?.wrappedByDeviceId
			);
			if (!approver) {
				this.pairingState = 'error';
				this.pairingMessage = 'The approving device is missing from the sync list.';
				return;
			}
			const groupKey = await unwrapGroupKey(
				self.wrappedKey,
				pending.wrappingPrivateKey,
				approver.wrappingPublicKey
			);
			const config: SyncConfig = {
				groupId: pending.groupId,
				deviceId: pending.deviceId,
				deviceName: pending.deviceName,
				groupKey,
				signingPrivateKey: pending.signingPrivateKey,
				signingPublicKey: pending.signingPublicKey,
				wrappingPrivateKey: pending.wrappingPrivateKey,
				wrappingPublicKey: pending.wrappingPublicKey,
				initialSync: true
			};
			if (pending.replaceLocal) await tracker.resetAll();
			await saveSyncConfig(config);
			this.config = config;
			this.manifest = manifest;
			this.pendingPairing = null;
			this.cancelPairingPoll();
			this.pairingState = 'idle';
			this.pairingMessage = '';
			this.startBackground();
			await this.syncNow();
			if (this.docVersion === 0) {
				// KV can briefly lag behind the first push; try once more before showing
				// an empty tracker on the newly paired device.
				await new Promise((resolve) => setTimeout(resolve, 2000));
				if (!pending.cancelled) await this.syncNow();
			}
			toast.push('This device was approved and is now syncing.', 'success', 8000);
		} catch (error) {
			if (this.pendingPairing?.cancelled) return;
			this.pairingState = 'error';
			this.pairingMessage =
				error instanceof Error ? error.message : 'Could not check the approval status.';
		}
	}

	async rotatePairingCode(): Promise<void> {
		if (!this.config || !this.manifest) return;
		await this.runExclusive(async () => {
			const code = generatePairingCode();
			const codeHash = await sha256Base64Url(code);
			const codeExpiresAt = new Date(Date.now() + PAIRING_WINDOW).toISOString();
			const manifest = await rotateCodeApi(
				this.config!,
				codeHash,
				codeExpiresAt,
				this.manifest!.version
			);
			this.manifest = manifest;
			this.pairingCode = { code, expiresAt: codeExpiresAt };
		});
	}

	async approveDevice(deviceId: string): Promise<void> {
		if (!this.config || !this.manifest) return;
		await this.runExclusive(async () => {
			const pending = this.manifest!.devices.find((device) => device.id === deviceId);
			if (!pending || !this.config) return;
			const wrappedKey = await wrapGroupKey(
				this.config.groupKey,
				this.config.wrappingPrivateKey,
				pending.wrappingPublicKey,
				this.config.deviceId
			);
			this.manifest = await approveDeviceApi(
				this.config,
				deviceId,
				wrappedKey,
				this.manifest!.version
			);
			this.notifiedPending.delete(deviceId);
			toast.push(`${pending.name} can now sync.`, 'success', 6000);
		});
	}

	async removeDevice(deviceId: string): Promise<void> {
		if (!this.config || !this.manifest) return;
		await this.runExclusive(async () => {
			this.manifest = await removeDeviceApi(this.config!, deviceId, this.manifest!.version);
			this.notifiedPending.delete(deviceId);
		});
	}

	async disableSync(): Promise<void> {
		this.stopBackground();
		this.cancelPairing();
		this.config = null;
		this.manifest = null;
		this.pairingCode = null;
		this.status = 'idle';
		this.lastSyncedAt = null;
		this.error = null;
		localStorage.removeItem(LAST_SYNC_KEY);
		await clearSyncConfig();
	}

	async syncNow(): Promise<void> {
		if (!this.config || !tracker.loaded || this.busy) return;
		if (typeof navigator !== 'undefined' && !navigator.onLine) {
			this.status = 'offline';
			return;
		}
		this.busy = true;
		this.status = 'syncing';
		this.error = null;
		try {
			const manifest = await fetchManifest(this.config);
			this.manifest = manifest;
			this.notifyPendingDevices(manifest);

			const remote = await fetchDoc(this.config);
			if (remote) await this.applyRemoteDoc(remote, true);

			await this.pushDocument();

			const images = await fetchImages(this.config);
			await this.syncImages(images);

			this.lastSyncedAt = new Date().toISOString();
			localStorage.setItem(LAST_SYNC_KEY, this.lastSyncedAt);
			this.status = 'idle';
		} catch (error) {
			if (error instanceof SyncApiError && error.status === 409) {
				try {
					const manifest = await fetchManifest(this.config);
					this.manifest = manifest;
				} catch {
					/* leave the original error */
				}
			}
			this.status = navigator.onLine ? 'error' : 'offline';
			this.error = error instanceof Error ? error.message : 'Sync failed.';
		} finally {
			this.busy = false;
		}
	}

	private async applyRemoteDoc(remote: { version: number; iv: string; ciphertext: string }, broadcast = true): Promise<void> {
		if (!this.config || remote.version <= this.docVersion) return;
		const combined = new Uint8Array([
			...fromBase64(remote.iv),
			...fromBase64(remote.ciphertext)
		]);
		const bytes = await decryptBinary(this.config.groupKey, combined);
		if (this.config.initialSync) {
			await tracker.replaceDoc(bytes, broadcast);
			this.lastPushedHash = await sha256Base64Url(bytes);
			this.config = { ...this.config, initialSync: false };
			await saveSyncConfig(this.config);
		} else {
			await tracker.mergeDoc(bytes, broadcast);
		}
		this.docVersion = remote.version;
	}

	private async pushDocument(): Promise<void> {
		if (!this.config) return;
		const hasContent =
			tracker.data.generations.length > 0 ||
			tracker.data.changelog.length > 0 ||
			tracker.data.rules.trim().length > 0;
		// A newly paired device adopts the group's document before it may push.
		if (this.config.initialSync && !hasContent) return;
		const bytes = await tracker.docBinary();
		const hash = await sha256Base64Url(bytes);
		if (hash === this.lastPushedHash) return;
		const encrypted = await encryptBinary(this.config.groupKey, bytes);
		const payload = {
			baseVersion: this.docVersion,
			version: this.docVersion,
			iv: toBase64(encrypted.subarray(0, 12)),
			ciphertext: toBase64(encrypted.subarray(12))
		};
		try {
			this.docVersion = await pushDoc(this.config, payload);
			this.lastPushedHash = hash;
		} catch (error) {
			if (!(error instanceof SyncApiError) || error.status !== 409) throw error;
			const remote = await fetchDoc(this.config);
			if (remote) await this.applyRemoteDoc(remote, true);
			const retryBytes = await tracker.docBinary();
			const retryHash = await sha256Base64Url(retryBytes);
			const retry = await encryptBinary(this.config.groupKey, retryBytes);
			this.docVersion = await pushDoc(this.config, {
				baseVersion: this.docVersion,
				version: this.docVersion,
				iv: toBase64(retry.subarray(0, 12)),
				ciphertext: toBase64(retry.subarray(12))
			});
			this.lastPushedHash = retryHash;
		}
	}

	private async syncImages(remoteImages: Record<string, string>): Promise<void> {
		if (!this.config) return;
		const mimeById = new Map<string, string>();
		for (const generation of tracker.data.generations) {
			for (const game of generation.games) {
				for (const memory of game.memories) mimeById.set(memory.id, memory.mimeType);
				if (game.icon?.kind === 'media') mimeById.set(game.icon.value, 'image/webp');
			}
		}
		for (const id of mediaIds(tracker.data)) {
			const blob = await loadImage(id);
			const localHash = blob ? await sha256Base64Url(new Uint8Array(await blob.arrayBuffer())) : null;
			const remoteHash = remoteImages[id];
			if (blob && localHash !== remoteHash) {
				const encrypted = await encryptBinary(
					this.config.groupKey,
					new Uint8Array(await blob.arrayBuffer())
				);
				await pushImage(this.config, id, localHash!, encrypted);
				remoteImages[id] = localHash!;
			} else if (!blob && remoteHash) {
				try {
					const encrypted = await fetchImage(this.config, id);
					const bytes = await decryptBinary(this.config.groupKey, encrypted);
					const mimeType = mimeById.get(id) ?? 'application/octet-stream';
					await saveImage(id, new Blob([bytes as unknown as BlobPart], { type: mimeType }));
				} catch (error) {
					console.error('Could not download synced image', id, error);
				}
			}
		}
	}

	private notifyPendingDevices(manifest: SyncManifest): void {
		for (const device of manifest.devices) {
			if (device.status !== 'pending' || device.id === this.config?.deviceId) continue;
			if (this.notifiedPending.has(device.id)) continue;
			this.notifiedPending.add(device.id);
			toast.push(`${device.name} is requesting sync access. Approve it in Settings.`, 'info', 12000);
		}
	}

	private scheduleSync(): void {
		if (!this.config) return;
		if (this.localChangeTimer) clearTimeout(this.localChangeTimer);
		this.localChangeTimer = setTimeout(() => {
			this.localChangeTimer = null;
			if (this.busy) {
				this.scheduleSync();
				return;
			}
			void this.pushLocalChange();
		}, 50);
	}

	/** Fast path for local edits: push the document without a manifest/doc pull. */
	private async pushLocalChange(): Promise<void> {
		if (!this.config || !tracker.loaded) return;
		if (typeof navigator !== 'undefined' && !navigator.onLine) {
			this.status = 'offline';
			return;
		}
		this.busy = true;
		this.status = 'syncing';
		this.error = null;
		try {
			await this.pushDocument();
			this.lastSyncedAt = new Date().toISOString();
			localStorage.setItem(LAST_SYNC_KEY, this.lastSyncedAt);
			this.status = 'idle';
			this.scheduleFullSync();
		} catch (error) {
			this.status = navigator.onLine ? 'error' : 'offline';
			this.error = error instanceof Error ? error.message : 'Sync failed.';
			this.scheduleFullSync();
		} finally {
			this.busy = false;
		}
	}

	/** Follow-up pass for images, manifest changes and last-seen timestamps. */
	private scheduleFullSync(): void {
		if (!this.config) return;
		if (this.fullSyncTimer) clearTimeout(this.fullSyncTimer);
		this.fullSyncTimer = setTimeout(() => {
			this.fullSyncTimer = null;
			void this.syncNow();
		}, 1500);
	}

	private startBackground(): void {
		if (this.backgroundStarted) return;
		this.backgroundStarted = true;
		this.pollTimer = setInterval(() => {
			if (document.visibilityState === 'visible') void this.syncNow();
		}, 30000);
		window.addEventListener('online', this.handleOnline);
		document.addEventListener('visibilitychange', this.handleVisibility);
		void this.startLive();
	}

	private stopBackground(): void {
		this.backgroundStarted = false;
		if (this.pollTimer) clearInterval(this.pollTimer);
		this.pollTimer = null;
		window.removeEventListener('online', this.handleOnline);
		document.removeEventListener('visibilitychange', this.handleVisibility);
		if (this.localChangeTimer) clearTimeout(this.localChangeTimer);
		this.localChangeTimer = null;
		if (this.fullSyncTimer) clearTimeout(this.fullSyncTimer);
		this.fullSyncTimer = null;
		this.stopLive();
	}

	private handleOnline = () => {
		void this.startLive();
		void this.syncNow();
	};

	private handleVisibility = () => {
		if (document.visibilityState !== 'visible') return;
		void this.startLive();
		void this.syncNow();
	};

	private async startLive(): Promise<void> {
		if (!this.config || this.liveSocket || typeof WebSocket === 'undefined') return;
		const config = this.config;
		try {
			const url = await liveSocketUrl(config);
			if (this.config !== config || this.liveSocket) return;
			const socket = new WebSocket(url);
			this.liveSocket = socket;
			socket.onopen = () => {
				this.liveRetry = 0;
			};
			socket.onmessage = (event) => {
				void this.handleLiveMessage(event.data);
			};
			socket.onclose = () => {
				if (this.liveSocket === socket) this.liveSocket = null;
				this.scheduleLiveReconnect();
			};
			socket.onerror = () => {
				try {
					socket.close();
				} catch {
					/* ignore */
				}
			};
		} catch {
			this.scheduleLiveReconnect();
		}
	}

	private stopLive(): void {
		if (this.liveReconnectTimer) clearTimeout(this.liveReconnectTimer);
		this.liveReconnectTimer = null;
		this.liveRetry = 0;
		const socket = this.liveSocket;
		this.liveSocket = null;
		try {
			socket?.close();
		} catch {
			/* ignore */
		}
	}

	private scheduleLiveReconnect(): void {
		if (!this.config || this.liveReconnectTimer) return;
		const delays = [1000, 2000, 5000, 15000, 30000];
		const delay = delays[Math.min(this.liveRetry, delays.length - 1)];
		this.liveRetry += 1;
		this.liveReconnectTimer = setTimeout(() => {
			this.liveReconnectTimer = null;
			void this.startLive();
		}, delay);
	}

	private async handleLiveMessage(raw: unknown): Promise<void> {
		if (typeof raw !== 'string') return;
		let message: {
			type?: string;
			doc?: { version: number; iv: string; ciphertext: string };
			manifest?: SyncManifest;
			originDeviceId?: string;
		};
		try {
			message = JSON.parse(raw);
		} catch {
			return;
		}
		if (!this.config) return;
		if (message.originDeviceId === this.config.deviceId) return;

		if (message.type === 'doc' && message.doc) {
			try {
				await this.applyRemoteDoc(message.doc, true);
			} catch (error) {
				console.error('Could not apply realtime sync message', error);
			}
			return;
		}

		if (message.type === 'manifest') {
			if (message.manifest) {
				this.manifest = message.manifest;
				this.notifyPendingDevices(message.manifest);
			}
			void this.syncNow();
		}
	}

	private async runExclusive(task: () => Promise<void>): Promise<void> {
		this.busy = true;
		this.error = null;
		try {
			await task();
			this.status = 'idle';
		} catch (error) {
			this.status = 'error';
			this.error = error instanceof Error ? error.message : 'Sync operation failed.';
			throw error;
		} finally {
			this.busy = false;
		}
	}
}

export const sync = new SyncStore();
