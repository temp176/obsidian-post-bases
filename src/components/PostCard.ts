import type { Post } from '../models/Post';

export function renderPostCard(
	parent: HTMLElement,
	post: Post,
	openNote: (path: string) => void,
): { noteButton: HTMLButtonElement; sourceLink?: HTMLAnchorElement } {
	const { displayName, username, published, body, noteLabel, notePath } = post;
	const card = parent.createEl('article', { cls: 'post-bases-card' });
	const header = card.createEl('header', { cls: 'post-bases-header' });
	header.createEl('strong', { text: displayName });
	if (username) header.createSpan({ text: `@${username}` });
	if (published) header.createSpan({ text: published, cls: 'post-bases-date' });

	if (body) card.createEl('p', { text: body, cls: 'post-bases-body' });

	const footer = card.createEl('footer', { cls: 'post-bases-footer' });
	if (noteLabel !== displayName) footer.createSpan({ text: noteLabel });
	let sourceLink: HTMLAnchorElement | undefined;
	if (post.sourceUrl) {
		sourceLink = footer.createEl('a', {
			text: 'Open source ↗',
			cls: 'post-bases-source',
			attr: {
				href: post.sourceUrl,
				target: '_blank',
				rel: 'noopener noreferrer',
				title: post.sourceUrl,
				'aria-label': `Open source for ${noteLabel} in a new tab`,
				'data-note-path': notePath,
			},
		});
	}
	const noteButton = footer.createEl('button', {
		text: 'Open note',
		cls: 'post-bases-note',
		attr: {
			type: 'button',
			'aria-label': `Open note ${noteLabel} in a new tab`,
			'data-note-path': notePath,
		},
	});
	noteButton.addEventListener('click', () => openNote(notePath));
	return { noteButton, sourceLink };
}
