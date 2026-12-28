import type { StatusAppearance } from '../views/viewOptions';
import { renderFavorite } from './PostFavorite';
import { NO_STATUS, applyStatusColor, renderStatus, type StatusEditor } from './PostStatus';
import { getFrontMatterInfo, setIcon } from 'obsidian';
import { createImageBudget, externalImages, type ImageBudget, type Candidate } from '../utils/externalImages';
import type { Post, PostImage } from '../models/Post';
import { renderAttachments, type MediaOptions } from './PostMedia';
import { renderAvatar } from './PostAvatar';
import { renderMarkdownPreview, updateLinkFocus } from './PostMarkdown';

interface PostCardOptions {
	showStatus: boolean;
	statusAppearance: StatusAppearance;
	editFavorite?: (value: boolean) => Promise<void>;
	editTags?: (trigger: HTMLButtonElement) => void;
	editStatus?: StatusEditor;
	equalHeight: boolean;
	markdown: boolean;
	previousText?: string;
	inspectImages: boolean;
	automatic: boolean;
	openWikiLink: (target: string) => void;
	showDisplayName: boolean;
	showAvatar: boolean;
	avatarSize: number;
	avatarRequest?: { signal: AbortSignal; automatic: boolean };
	media: MediaOptions;
	bodyLines: number;
	expanded: boolean;
	setExpanded: (expanded: boolean) => void;
}

export function renderPostCard(
	parent: HTMLElement,
	post: Post,
	openNote: (path: string) => void,
	options: PostCardOptions,
) {
	const { displayName, username, published, body, noteLabel, notePath } = post;
	const budget = createImageBudget();
	const card = parent.createEl('article', { cls: 'post-bases-card' });
	if (options.showAvatar || options.showDisplayName || username || published) {
		const header = renderHeader(card, post, options, budget);
		renderFavorite(header, post, options.editFavorite);
	} else if (post.favorite || options.editFavorite) {
		card.addClass('has-standalone-favorite');
		if (options.editFavorite) card.addClass('has-editable-favorite');
		renderFavorite(card, post, options.editFavorite);
	}

	const slot = options.equalHeight ? card.createDiv('post-bases-body-slot') : card;
	let paragraph: HTMLParagraphElement | undefined;
	if (body || post.useNoteBody) {
		paragraph = slot.createEl('p', { text: body ?? '', cls: 'post-bases-body' });
		paragraph.hidden = post.useNoteBody;
		if (!paragraph.hidden) card.addClass('has-visible-body');
		if (options.bodyLines) addBodyToggle(slot, paragraph, notePath, options);
	}
	const carousel = options.inspectImages ? undefined : renderAttachments(card, post, options.media);

	const footer = card.createEl('footer', { cls: 'post-bases-footer' });
	if (options.equalHeight) footer.addClass('is-aligned');
	if (!options.showDisplayName || noteLabel !== displayName) {
		footer.createSpan({ cls: 'post-bases-note-label', text: noteLabel });
	}
	const { editTags, editStatus } = options;
	const tags = editTags || (post.tags.length && (options.equalHeight || options.showStatus))
		? footer.createSpan('post-bases-tags') : footer;
	for (const tag of post.tags) tags.createSpan({ cls: 'post-bases-tag', text: `#${tag}` });
	if (editTags) {
		tags.addClass('has-tag-editor');
		const edit = tags.createEl('button', {
			cls: 'post-bases-edit-tags',
			attr: { type: 'button', 'data-note-path': notePath, 'aria-haspopup': 'dialog',
				'aria-label': post.tags.length ? 'Edit tags' : 'Add tags' },
		});
		setIcon(edit, 'plus');
		edit.addEventListener('click', () => editTags(edit));
	}
	const bottom = footer.createDiv('post-bases-actions');
	if (options.showStatus) {
		const controls = bottom.createDiv('post-bases-status-controls');
		if (editStatus) {
			renderStatus(controls, editStatus, options.statusAppearance);
			const manage = controls.createEl('button', {
				cls: 'clickable-icon post-bases-preset-icon post-bases-manage-presets',
				attr: { type: 'button', 'aria-label': 'Manage status presets', 'aria-haspopup': 'dialog' },
			});
			setIcon(manage, 'settings');
		} else {
			const pill = controls.createSpan({ cls: 'post-bases-status post-bases-status-pill', text: post.status || NO_STATUS });
			applyStatusColor(pill, post.status ?? '', options.statusAppearance);
		}
	}
	const actions = bottom.createDiv('post-bases-links');
	if (post.sourceUrl) {
		const source = actions.createEl('a', {
			cls: 'post-bases-source',
			attr: {
				href: post.sourceUrl,
				target: '_blank',
				rel: 'noopener noreferrer',
				'aria-label': `Open source for ${noteLabel} in a new tab`,
				'data-note-path': notePath,
			},
		});
		setIcon(source, 'external-link');
		source.createSpan({ text: 'Open source' });
	}
	const noteButton = actions.createEl('button', {
		cls: 'post-bases-note',
		attr: {
			type: 'button',
			'aria-label': `Open note ${noteLabel} in a new tab`,
			'data-note-path': notePath,
		},
	});
	setIcon(noteButton, 'book-open');
	noteButton.createSpan({ text: 'Open note' });
	noteButton.addEventListener('click', () => openNote(notePath));
	let displayedContent: string | undefined;
	function updateNote(text: string | undefined, images: PostImage[], pending: Candidate[] = []) {
		if (!post.useNoteBody || !paragraph) return;
		const content = text === undefined ? 'Note text unavailable' : noteText(text, images, pending);
		if (displayedContent === content) return;
		displayedContent = content;
		if (options.markdown) renderMarkdownPreview(paragraph, content, options.openWikiLink);
		else paragraph.setText(content);
		paragraph.hidden = !content;
		card.toggleClass('has-visible-body', !!content);
		if (!options.bodyLines) return;
		if (content) measureBody(paragraph);
		else {
			const toggle = paragraph.nextElementSibling as HTMLButtonElement;
			if (toggle.matches(':focus')) noteButton.focus({ preventScroll: true });
			toggle.hidden = true;
		}
	}

	// Restore text before paint. Only a fresh read can initiate image requests.
	if (options.previousText !== undefined) {
		updateNote(options.previousText, post.attachments, options.inspectImages ? externalImages(options.previousText) : []);
	}

	function inspectBody(text: string | undefined, signal: AbortSignal) {
		if (signal.aborted) return;
		const candidates = options.inspectImages && text ? externalImages(text) : [];
		updateNote(text, post.attachments, candidates);
		if (!options.inspectImages) return;
		const state = renderAttachments(card, post, options.media, {
			candidates, signal, budget, automatic: options.automatic,
		});
		const gallery = card.querySelector('.post-bases-attachments');
		if (gallery) footer.before(gallery);
		return state;
	}
	return { carousel, inspectBody };
}

function renderHeader(card: HTMLElement, post: Post, options: PostCardOptions, budget: ImageBudget): HTMLElement {
	const { displayName, username, published } = post;
	const header = card.createEl('header', { cls: 'post-bases-header' });
	if (options.showAvatar) renderAvatar(card, header, post, options.avatarSize, options.avatarRequest, budget);
	if (!options.showDisplayName && !username && !published) return header;
	const identity = header.createDiv('post-bases-identity');
	if (options.showDisplayName) identity.createEl('strong', { text: displayName });
	if (username) identity.createSpan({ text: `@${username}` });
	if (published) identity.createSpan({ text: published, cls: 'post-bases-date' });
	return header;
}

function noteText(text: string, images: PostImage[], pending: Candidate[]): string {
	const omitted = images.filter(image => image.src);
	const ranges = pending.length
		? [...omitted, ...pending].sort((a, b) => (a.offset ?? -1) - (b.offset ?? -1))
		: omitted;
	const start = getFrontMatterInfo(text).contentStart;
	let end = text.length;
	const parts: string[] = [];
	// Only remove exact matches. Cached offsets may belong to an earlier edit.
	for (let i = ranges.length - 1; i >= 0; i--) {
		const image = ranges[i];
		if (!image?.markup || image.offset === undefined) continue;
		const { offset, markup } = image;
		if (offset < start || offset + markup.length > end || !text.startsWith(markup, offset)) continue;
		const after = offset + markup.length;
		const lineStart = Math.max(start, text.lastIndexOf('\n', offset - 1) + 1);
		const newline = text.indexOf('\n', after);
		const lineEnd = newline < 0 ? text.length : newline + 1;
		// Drop the image's own line break, preserving surrounding paragraph breaks.
		if (lineEnd <= end && !text.slice(lineStart, offset).trim() && !text.slice(after, lineEnd).trim()) {
			parts.push(text.slice(lineEnd, end));
			end = lineStart;
		} else {
			parts.push(text.slice(after, end));
			end = offset;
		}
	}
	parts.push(text.slice(start, end));
	return parts.reverse().join('').trimEnd().replace(/^(?:[ \t]*\r?\n)+/, '');
}

let bodyId = 0;

function addBodyToggle(card: HTMLElement, body: HTMLElement, notePath: string, options: PostCardOptions) {
	body.id = `post-bases-body-${++bodyId}`;
	body.style.setProperty('--post-bases-lines', String(options.bodyLines));
	const toggle = card.createEl('button', {
		cls: 'post-bases-body-toggle',
		attr: { type: 'button', 'aria-controls': body.id, 'data-note-path': notePath },
	});
	toggle.hidden = true;
	function update(expanded: boolean) {
		body.toggleClass('is-clamped', !expanded);
		toggle.setAttribute('aria-expanded', String(expanded));
		if (options.markdown) updateLinkFocus(body);
		toggle.setText(expanded ? 'Show less' : 'Show more');
	}
	update(options.expanded);
	toggle.addEventListener('click', () => {
		const expanded = toggle.getAttribute('aria-expanded') !== 'true';
		update(expanded);
		options.setExpanded(expanded);
	});
}

const collapsedHeights = new WeakMap<HTMLElement, number>();

// Measure the collapsed preview, including its toggle, even while the reader
// has expanded this card. Only its own gallery should follow the expanded text.
export function previewHeight(slot: HTMLElement): number {
	const body = slot.querySelector<HTMLElement>('.post-bases-body:not([hidden])');
	if (!body) return 0;
	const extra = body.nextElementSibling?.getAttribute('aria-expanded') === 'true'
		? Math.max(0, body.offsetHeight - (collapsedHeights.get(body) ?? body.offsetHeight)) : 0;
	return slot.offsetHeight - (parseFloat(slot.style.paddingTop) || 0) -
		(parseFloat(slot.style.paddingBottom) || 0) - extra;
}

export function measureBody(body: HTMLElement): void {
	const toggle = body.nextElementSibling as HTMLButtonElement | null;
	if (!toggle || !body.clientWidth) return;
	let sample = body;
	if (!body.classList.contains('is-clamped')) {
		sample = body.cloneNode(true) as HTMLElement;
		sample.removeAttribute('id');
		sample.addClass('is-clamped');
		sample.addClass('post-bases-measure');
		sample.style.width = `${body.getBoundingClientRect().width}px`;
		body.before(sample);
	}
	collapsedHeights.set(body, sample.offsetHeight);
	const overflows = sample.scrollHeight > sample.clientHeight + 1;
	if (sample !== body) sample.remove();
	if (!overflows && toggle.matches(':focus')) {
		body.closest('article')?.querySelector<HTMLElement>('.post-bases-note')?.focus({ preventScroll: true });
	}
	toggle.hidden = !overflows;
	if (body.classList.contains('post-bases-markdown')) updateLinkFocus(body);
}
