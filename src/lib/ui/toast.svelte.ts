import { uid } from '#lib/data/ids';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
	id: string;
	text: string;
	tone: ToastTone;
}

class ToastStore {
	toasts = $state<Toast[]>([]);

	push(text: string, tone: ToastTone = 'success'): void {
		const id = uid(6);
		this.toasts = [...this.toasts, { id, text, tone }];
		setTimeout(() => this.dismiss(id), 4000);
	}

	dismiss(id: string): void {
		this.toasts = this.toasts.filter((toast) => toast.id !== id);
	}
}

export const toast = new ToastStore();
