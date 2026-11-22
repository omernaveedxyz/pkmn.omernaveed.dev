export interface SyncWrappedKey {
	iv: string;
	ciphertext: string;
	wrappedByDeviceId: string;
}

export interface SyncDevice {
	id: string;
	name: string;
	status: 'pending' | 'approved';
	signingPublicKey: JsonWebKey;
	wrappingPublicKey: JsonWebKey;
	addedAt: string;
	approvedAt?: string;
	approvedBy?: string;
	wrappedKey?: SyncWrappedKey;
	lastSeenAt?: string;
}

export interface SyncManifest {
	groupId: string;
	version: number;
	createdAt: string;
	codeHash: string | null;
	codeExpiresAt: string | null;
	devices: SyncDevice[];
}

export interface SyncConfig {
	groupId: string;
	deviceId: string;
	deviceName: string;
	groupKey: string;
	signingPrivateKey: JsonWebKey;
	signingPublicKey: JsonWebKey;
	wrappingPrivateKey: JsonWebKey;
	wrappingPublicKey: JsonWebKey;
	/** A newly paired device adopts the first remote doc instead of merging roots. */
	initialSync?: boolean;
}

export interface SyncImageManifest {
	[imageId: string]: string;
}

export interface SyncPairingCode {
	code: string;
	expiresAt: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncDeviceView extends SyncDevice {
	isCurrent: boolean;
}
