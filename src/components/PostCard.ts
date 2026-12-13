import { setIcon } from 'obsidian';
import type { Post } from '../models/Post';
import { renderAttachments, type MediaOptions } from './PostMedia';

interface PostCardOptions {
	showDisplayName: boolean;
	showAvatar: boolean;
	avatarSize: number;
	media: MediaOptions;
}

export function renderPostCard(
	parent: HTMLElement,
	post: Post,
	openNote: (path: string) => void,
	options: PostCardOptions,
) {
	const { displayName, username, published, body, noteLabel, notePath } = post;
	const card = parent.createEl('article', { cls: 'post-bases-card' });
	if (options.showAvatar || options.showDisplayName || username || published) {
		renderHeader(card, post, options);
	}

	if (body) card.createEl('p', { text: body, cls: 'post-bases-body' });
	const controls = renderAttachments(card, post, options.media);

	const footer = card.createEl('footer', { cls: 'post-bases-footer' });
	if (!options.showDisplayName || noteLabel !== displayName) footer.createSpan({ text: noteLabel });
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
	return { noteButton, sourceLink, controls };
}

function renderHeader(card: HTMLElement, post: Post, options: PostCardOptions): void {
	const { displayName, username, published } = post;
	const header = card.createEl('header', { cls: 'post-bases-header' });
	if (options.showAvatar) {
		const avatar = header.createDiv({ cls: 'post-bases-avatar', attr: { 'aria-hidden': 'true' } });
		avatar.style.setProperty('--post-bases-avatar-size', `${options.avatarSize}px`);
		const placeholder = avatar.createSpan({ cls: 'post-bases-avatar-placeholder' });
		setIcon(placeholder, 'user-round');
		if (post.avatar) {
			const image = avatar.createEl('img', {
				attr: {
					alt: '',
					loading: 'lazy',
					decoding: 'async',
				},
			});
			image.addEventListener('load', () => placeholder.addClass('is-hidden'), { once: true });
			image.addEventListener('error', () => image.remove(), { once: true });
			image.src = post.avatar;
		}
	}
	if (!options.showDisplayName && !username && !published) return;
	const identity = header.createDiv('post-bases-identity');
	if (options.showDisplayName) identity.createEl('strong', { text: displayName });
	if (username) identity.createSpan({ text: `@${username}` });
	if (published) identity.createSpan({ text: published, cls: 'post-bases-date' });
}
