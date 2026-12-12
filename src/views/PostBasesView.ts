import { BasesView, Notice, type QueryController } from 'obsidian';
import { renderPostCard } from '../components/PostCard';
import { toPost } from '../utils/properties';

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
		const focused = this.containerEl.querySelector('[data-note-path]:focus');
		const focusedPath = focused?.getAttribute('data-note-path');
		const sourceFocused = focused?.matches('a');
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
		const openNote = (path: string) => void this.openNote(path);
		for (const entry of notes) {
			const { basename, parent } = entry.file;
			const noteLabel = nameCounts.get(basename) === 1
				? basename
				: `${basename} (${parent?.path || '/'})`;
			const post = toPost(entry, noteLabel);
			const { noteButton, sourceLink } = renderPostCard(listEl.createEl('li'), post, openNote);
			if (post.notePath === focusedPath) {
				const target = sourceFocused && sourceLink ? sourceLink : noteButton;
				target.focus({ preventScroll: true });
			}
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
