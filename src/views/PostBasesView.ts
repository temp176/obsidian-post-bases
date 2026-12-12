import { BasesView, Notice, type QueryController } from 'obsidian';

// Bases stores this ID in saved view configurations.
export const POSTS_VIEW_TYPE = 'post-bases-posts';

export class PostBasesView extends BasesView {
	readonly type = POSTS_VIEW_TYPE;
	private readonly containerEl: HTMLElement;

	constructor(controller: QueryController, parentEl: HTMLElement) {
		super(controller);
		this.containerEl = parentEl.createDiv('post-bases-view');
		this.register(() => this.containerEl.remove());
	}

	onDataUpdated(): void {
		const focusedPath = this.containerEl.querySelector('button:focus')?.getAttribute('data-note-path');
		this.containerEl.empty();

		const notes = this.data.data.filter(entry => entry.file.extension.toLowerCase() === 'md');
		if (notes.length === 0) {
			this.containerEl.createEl('p', { text: 'No Markdown notes to display.' });
			return;
		}

		const nameCounts = new Map<string, number>();
		for (const { file } of notes) {
			nameCounts.set(file.basename, (nameCounts.get(file.basename) ?? 0) + 1);
		}

		const listEl = this.containerEl.createEl('ul');
		for (const { file } of notes) {
			const { basename, path } = file;
			const label = nameCounts.get(basename) === 1
				? basename
				: `${basename} (${file.parent?.path || '/'})`;
			const button = listEl.createEl('li').createEl('button', {
				text: label,
				cls: 'post-bases-note',
				attr: {
					type: 'button',
					'aria-label': `Open ${label} in a new tab`,
					'data-note-path': path,
				},
			});
			button.addEventListener('click', () => void this.openNote(path));
			if (path === focusedPath) button.focus({ preventScroll: true });
		}
	}

	private async openNote(path: string): Promise<void> {
		// The note may have moved or been deleted since the last query update.
		const file = this.app.vault.getFileByPath(path);
		if (!file) {
			new Notice('This note is no longer available.');
			return;
		}

		try {
			await this.app.workspace.getLeaf('tab').openFile(file);
		} catch {
			new Notice('Could not open the note.');
		}
	}
}
