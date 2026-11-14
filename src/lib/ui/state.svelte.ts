class UiStore {
	editMode = $state(false);
	settingsOpen = $state(false);

	toggleEdit(): void {
		this.editMode = !this.editMode;
	}

	openSettings(): void {
		this.settingsOpen = true;
	}

	closeSettings(): void {
		this.settingsOpen = false;
	}
}

export const ui = new UiStore();
