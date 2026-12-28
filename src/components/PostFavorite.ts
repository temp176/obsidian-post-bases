import { Notice, setIcon } from 'obsidian';
import { EditError } from '../utils/propertyEditing';
import type { Post } from '../models/Post';

export function renderFavorite(
	parent: HTMLElement, post: Post, save?: (value: boolean) => Promise<void>,
): void {
	const cls = 'post-bases-favorite';
	if (!save) {
		if (!post.favorite) return;
		const star = parent.createSpan({ cls, attr: { role: 'img', 'aria-label': 'Favorite' } });
		setIcon(star, 'star');
		return;
	}
	const button = parent.createEl('button', {
		cls, attr: { type: 'button', 'data-note-path': post.notePath },
	});
	setIcon(button, 'star');
	let active = post.favorite === true;
	function update() {
		const action = active ? 'Remove from favorites' : 'Add to favorites';
		button.setAttribute('aria-label', `${action} — ${post.noteLabel}`);
		button.setAttribute('aria-pressed', String(active));
	}
	update();
	button.addEventListener('click', () => {
		if (button.hasAttribute('aria-busy')) return;
		button.setAttribute('aria-busy', 'true');
		void save(!active).then(() => {
			active = !active;
			update();
		}).catch(error => {
			new Notice(error instanceof EditError ? error.message : 'Could not save the favorite.');
		}).finally(() => button.removeAttribute('aria-busy'));
	});
}
