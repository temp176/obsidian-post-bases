import { BasesView, Notice, type QueryController } from 'obsidian';
import { renderPostCard } from '../components/PostCard';
import { toPost } from '../utils/properties';
import { getAvatarSize, getImageLayout, getLayout, getPropertyMapping } from './viewOptions';

// Bases stores this ID in saved view configurations.
export const POSTS_VIEW_TYPE = 'post-bases-posts';

export class PostBasesView extends BasesView {
	readonly type = POSTS_VIEW_TYPE;
	private readonly containerEl: HTMLElement;
	private slidePositions = new Map<string, number>();

	constructor(controller: QueryController, parentEl: HTMLElement) {
		super(controller);
		this.containerEl = parentEl.createDiv('post-bases-view');
		this.register(() => this.containerEl.remove());
	}

	onDataUpdated(): void {
		const focused = this.containerEl.querySelector('[data-note-path]:focus');
		const focusedPath = focused?.getAttribute('data-note-path');
		const sourceFocused = focused?.matches('a');
		const slideAction = focused?.getAttribute('data-slide-action');
		const focusedGroup = focused?.closest('[data-group-key]');
		const focusedGroupKey = focusedGroup?.getAttribute('data-group-key');
		const focusedGroupHasKey = focusedGroup?.getAttribute('data-group-has-key');
		this.containerEl.empty();
		const layoutSettings = getLayout(this.config);
		this.containerEl.dataset.columns = layoutSettings.columns;
		this.containerEl.toggleClass('is-compact', layoutSettings.compact);
		this.containerEl.toggleClass('is-borderless', !layoutSettings.border);
		const previousPositions = this.slidePositions;
		const positions = new Map<string, number>();
		this.slidePositions = positions;

		const groups = this.data.groupedData;
		const showGroupHeadings = groups.length > 1 || (groups.length === 1 && groups[0]?.hasKey() === true);
		const visibleGroups = groups
			.map(group => ({
				group,
				notes: group.entries.filter(entry => entry.file.extension.toLowerCase() === 'md'),
			}))
			.filter(({ notes }) => notes.length > 0);
		const notes = visibleGroups.flatMap(({ notes }) => notes);
		if (notes.length === 0) {
			this.containerEl.createEl('p', { text: 'No Markdown notes to display.' });
			return;
		}

		const notePathsByName = new Map<string, Set<string>>();
		for (const { file } of notes) {
			const paths = notePathsByName.get(file.basename) ?? new Set<string>();
			paths.add(file.path);
			notePathsByName.set(file.basename, paths);
		}

		const mapping = getPropertyMapping(this.config);
		const avatarSize = getAvatarSize(this.config);
		const layout = getImageLayout(this.config);
		const openNote = (path: string) => void this.openNote(path);
		let preferredFocus: HTMLElement | undefined;
		let fallbackFocus: HTMLElement | undefined;
		for (const { group, notes: groupNotes } of visibleGroups) {
			const groupEl = this.containerEl.createDiv('post-bases-group');
			const hasKey = group.hasKey();
			const groupKey = hasKey ? group.key?.toString() ?? '' : '';
			groupEl.dataset.groupKey = groupKey;
			groupEl.dataset.groupHasKey = String(hasKey);
			if (showGroupHeadings) {
				const heading = groupKey.trim();
				groupEl.createEl('h3', {
					cls: 'post-bases-group-heading',
					text: heading || 'No value',
				});
			}
			const listEl = groupEl.createEl('ul');
			for (const entry of groupNotes) {
				const { basename, parent } = entry.file;
				const noteLabel = notePathsByName.get(basename)?.size === 1
					? basename
					: `${basename} (${parent?.path || '/'})`;
				const post = toPost(entry, noteLabel, mapping, this.app);
				const key = JSON.stringify([hasKey, groupKey, post.notePath]);
				const { noteButton, sourceLink, controls } = renderPostCard(listEl.createEl('li'), post, openNote, {
					showDisplayName: mapping.showDisplayName,
					showAvatar: mapping.avatar !== null,
					avatarSize,
					media: {
						layout,
						index: previousPositions.get(key) ?? 0,
						onChange: index => positions.set(key, index),
					},
				});
				if (post.notePath === focusedPath) {
					let target: HTMLElement = sourceFocused && sourceLink ? sourceLink : noteButton;
					if (controls && (slideAction === 'previous' || slideAction === 'next')) {
						target = controls[slideAction];
					}
					fallbackFocus ??= target;
					if (groupKey === focusedGroupKey && String(hasKey) === focusedGroupHasKey) {
						preferredFocus ??= target;
					}
				}
			}
		}
		(preferredFocus ?? fallbackFocus)?.focus({ preventScroll: true });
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
