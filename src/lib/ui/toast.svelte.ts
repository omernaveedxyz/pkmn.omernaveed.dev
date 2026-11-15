import { uid } from '#lib/data/ids';

export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
	id: string;
	text: string;
	tone: ToastTone;
}

class ToastStore {
	toasts = $state<Toast[]>([]);

	push(text: string, tone: ToastTone = 'success', duration = 4000): void {
		const id = uid(6);
		this.toasts = [...this.toasts, { id, text, tone }];
		setTimeout(() => this.dismiss(id), duration);
	}

	dismiss(id: string): void {
		this.toasts = this.toasts.filter((toast) => toast.id !== id);
	}
}

export const toast = new ToastStore();
