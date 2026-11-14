interface ConfirmOptions {
	title: string;
	message?: string;
	confirmLabel?: string;
	danger?: boolean;
}

interface ConfirmState {
	open: boolean;
	title: string;
	message: string;
	confirmLabel: string;
	danger: boolean;
}

class ConfirmStore {
	state = $state<ConfirmState>({
		open: false,
		title: '',
		message: '',
		confirmLabel: 'Delete',
		danger: true
	});

	private resolver: ((value: boolean) => void) | null = null;

	ask(options: ConfirmOptions): Promise<boolean> {
		this.resolver?.(false);
		this.state = {
			open: true,
			title: options.title,
			message: options.message ?? '',
			confirmLabel: options.confirmLabel ?? 'Delete',
			danger: options.danger ?? true
		};
		return new Promise((resolve) => {
			this.resolver = resolve;
		});
	}

	respond(value: boolean): void {
		this.state.open = false;
		const resolver = this.resolver;
		this.resolver = null;
		resolver?.(value);
	}
}

export const confirmDialog = new ConfirmStore();
