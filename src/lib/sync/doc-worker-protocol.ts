import type { AppData } from '#lib/types';

export interface InitRequest {
	type: 'init';
	id: number;
	/** JSON cache from localStorage, or null when it was cleared. */
	data: AppData | null;
	updatedAt: number;
}

export interface UpdateRequest {
	type: 'update';
	id: number;
	data: AppData;
	updatedAt: number;
}

export interface MergeRequest {
	type: 'merge';
	id: number;
	bytes: Uint8Array;
	broadcast: boolean;
}

export interface ReplaceRequest {
	type: 'replace';
	id: number;
	bytes: Uint8Array;
	broadcast: boolean;
}

export interface ResetRequest {
	type: 'reset';
	id: number;
	data: AppData;
	updatedAt: number;
}

export interface EncodeRequest {
	type: 'encode';
	id: number;
}

export type DocWorkerRequest =
	| InitRequest
	| UpdateRequest
	| MergeRequest
	| ReplaceRequest
	| ResetRequest
	| EncodeRequest;

export interface AckResponse {
	type: 'ack';
	id: number;
	updatedAt: number;
	/** Only present when a remote/cross-tab merge was folded into this update. */
	data?: AppData;
}

export interface DataResponse {
	type: 'data';
	/** Request id, or null for an unsolicited cross-tab merge. */
	id: number | null;
	data: AppData;
	updatedAt: number;
	/** True only for changes that originated in this tab. */
	local: boolean;
}

export interface EncodedResponse {
	type: 'encoded';
	id: number;
	bytes: Uint8Array;
}

export interface ErrorResponse {
	type: 'error';
	id: number | null;
	message: string;
}

export interface ReadyResponse {
	type: 'ready';
}

export type DocWorkerResponse =
	| AckResponse
	| DataResponse
	| EncodedResponse
	| ErrorResponse
	| ReadyResponse;

export interface WorkerDataUpdate {
	data: AppData;
	updatedAt: number;
	local: boolean;
}
