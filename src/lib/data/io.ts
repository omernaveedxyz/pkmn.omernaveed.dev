import { todayISO } from './dates';

/** Download a blob in the browser. */
export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}

/** Download a JSON backup file in the browser. */
export function downloadBackup(json: string): void {
	downloadBlob(
		new Blob([json], { type: 'application/json' }),
		`pkmn-tracker-${todayISO()}.json`
	);
}

export function readTextFile(file: File): Promise<string> {
	return file.text();
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
