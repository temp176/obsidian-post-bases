import { getFrontMatterInfo, setIcon } from 'obsidian';
import { createImageBudget, externalImages, loadExternalImages, whenVisible } from '../utils/externalImages';
import type { Post, PostImage } from '../models/Post';
import { renderAttachments, type MediaOptions } from './PostMedia';
import { renderAvatar } from './PostAvatar';
import { renderMarkdownPreview, updateLinkFocus } from './PostMarkdown';

interface PostCardOptions {
	markdown: boolean;
	previousText?: string;
	failedOffsets?: Set<number>;
	setFailedOffsets: (offsets: Set<number>) => void;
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
		renderHeader(card, post, options, budget);
	}

	let paragraph: HTMLParagraphElement | undefined;
	if (body || post.useNoteBody) {
		paragraph = card.createEl('p', { text: body ?? '', cls: 'post-bases-body' });
		paragraph.hidden = post.useNoteBody;
		if (options.bodyLines) addBodyToggle(card, paragraph, notePath, options);
	}
	const carousel = renderAttachments(card, post, options.media);

	const footer = card.createEl('footer', { cls: 'post-bases-footer' });
	if (!options.showDisplayName || noteLabel !== displayName) footer.createSpan({ text: noteLabel });
	for (const tag of post.tags) footer.createSpan({ cls: 'post-bases-tag', text: `#${tag}` });
	if (post.status) footer.createSpan({ cls: 'post-bases-status', text: post.status });
	if (post.sourceUrl) {
		footer.createEl('a', {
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
	let displayedContent: string | undefined;
	function updateNote(text: string | undefined, images: PostImage[], pending: ReturnType<typeof externalImages> = []) {
		if (!post.useNoteBody || !paragraph) return;
		const content = text === undefined ? 'Note text unavailable' : noteText(text, images, pending);
		if (displayedContent === content) return;
		displayedContent = content;
		if (options.markdown) renderMarkdownPreview(paragraph, content, options.openWikiLink);
		else paragraph.setText(content);
		paragraph.hidden = !content;
		if (!options.bodyLines) return;
		if (content) measureBody(paragraph);
		else {
			const toggle = paragraph.nextElementSibling as HTMLButtonElement;
			if (toggle.matches(':focus')) noteButton.focus({ preventScroll: true });
			toggle.hidden = true;
		}
	}

	// Restore text before paint. Only a fresh read can initiate image requests.
	function createPanel(candidates: ReturnType<typeof externalImages>) {
		const origins = [...new Set(candidates.map(candidate => candidate.url.origin))];
		const panel = card.createDiv('post-bases-external');
		footer.before(panel);
		const button = panel.createEl('button', {
			attr: { type: 'button', 'data-note-path': notePath },
		});
		const icon = button.createSpan({ attr: { 'aria-hidden': 'true' } });
		const label = button.createSpan();
		const status = panel.createSpan({ attr: { role: 'status' } });
		const hosts = origins.map(origin => new URL(origin).host).join(', ');
		return { panel, button, icon, label, status, hosts };
	}

	const { automatic, previousText } = options;
	const failed = automatic ? options.failedOffsets : undefined;
	let previousPanel: HTMLElement | undefined;
	const single = automatic && post.attachments.length === 1 && options.media.layout === 'carousel'
		? card.querySelector<HTMLElement>('.post-bases-attachments') : null;
	function prepareNote(text: string | undefined, candidates: ReturnType<typeof externalImages>) {
		// A second image turns a single thumbnail into a carousel with a row of dots.
		if (single) {
			const dots = single.querySelector('.post-bases-dots');
			if (candidates.length && !dots) single.createDiv('post-bases-dots');
			if (!candidates.length) dots?.remove();
		}
		// Retain the previous error layout until a fresh automatic request settles.
		const restoring = failed?.size && text === previousText && candidates.length;
		if (restoring && !previousPanel) {
			const { panel, button, icon, label, status, hosts } = createPanel(candidates);
			panel.inert = true;
			button.setAttribute('aria-disabled', 'true');
			setIcon(icon, 'refresh-cw');
			label.setText('Retry');
			status.setText(`${failed.size} unavailable · ${hosts}`);
			previousPanel = panel;
		} else if (!restoring) {
			previousPanel?.remove();
			previousPanel = undefined;
		}
		const loading = restoring ? candidates.filter(candidate => !failed.has(candidate.offset)) : candidates;
		updateNote(text, post.attachments, automatic ? loading : []);
	}
	if (previousText !== undefined) {
		prepareNote(previousText, automatic ? externalImages(previousText) : []);
	}

	function inspectBody(text: string | undefined, signal: AbortSignal, inspectImages: boolean) {
		if (signal.aborted) return;
		const candidates = inspectImages && text ? externalImages(text) : [];
		prepareNote(text, candidates);
		if (!text || !candidates.length) return;
		const { panel, button, icon, label, status, hosts } = createPanel(candidates);
		let pending = candidates;
		let slides = post.attachments;
		let active = carousel;
		function prompt(retry: boolean) {
			button.removeAttribute('aria-disabled');
			setIcon(icon, retry ? 'refresh-cw' : 'image-down');
			label.setText(retry ? 'Retry' : 'Load once');
			status.setText(retry ? `${pending.length} unavailable · ${hosts}` :
				`${pending.length} external image${pending.length === 1 ? '' : 's'} · ${hosts}`);
		}
		function load() {
			if (signal.aborted || !card.isConnected || button.hasAttribute('aria-disabled')) return;
			// Keep an existing gallery stationary during an automatic download.
			if (!slides.length && !previousPanel) panel.hidden = false;
			button.setAttribute('aria-disabled', 'true');
			setIcon(icon, 'loader-circle');
			label.setText('Loading…');
			void loadExternalImages(card.win, pending, signal, budget).then(remote => {
				if (signal.aborted || !card.isConnected) return;
				const current = slides[active?.index ?? 0];
				const replacements = new Map(remote.map(image => [image.offset, image]));
				pending = pending.filter(candidate => !replacements.get(candidate.offset)?.src);
				previousPanel?.remove();
				previousPanel = undefined;
				if (automatic) options.setFailedOffsets(new Set(pending.map(candidate => candidate.offset)));
				if (pending.length) panel.hidden = false;
				if (pending.length && !budget.remaining) {
					if (button.matches(':focus')) noteButton.focus({ preventScroll: true });
					button.remove();
					status.setText('External image download limit reached.');
				} else if (pending.length) prompt(true);
				else {
					if (button.matches(':focus')) noteButton.focus({ preventScroll: true });
					panel.remove();
				}
				if (!post.attachments.length && candidates.length === 1 && pending.length) {
					updateNote(text, slides);
					return;
				}
				const attachments = [...slides.filter(image => !replacements.has(image.offset)), ...remote]
					.sort((a, b) => (a.offset ?? -1) - (b.offset ?? -1));
				const selectedIndex = current ? attachments.indexOf(replacements.get(current.offset) ?? current) : 0;
				const gallery = card.querySelector<HTMLElement>('.post-bases-attachments');
				let action = gallery?.querySelector(':focus')?.getAttribute('data-slide-action');
				if (action?.startsWith('preview-')) {
					const focused = slides[Number(action.slice('preview-'.length))];
					if (focused) action = `preview-${attachments.indexOf(focused)}`;
				}
				slides = attachments;
				updateNote(text, slides);
				if (gallery) options.media.closeImage(gallery);
				gallery?.remove();
				const state = renderAttachments(card, { ...post, attachments }, {
					...options.media,
					previous: { index: selectedIndex },
				});
				const replacement = card.querySelector<HTMLElement>('.post-bases-attachments');
				if (replacement) (panel.isConnected ? panel : footer).before(replacement);
				if (action) replacement?.querySelector<HTMLElement>(`[data-slide-action="${action}"]`)?.focus({ preventScroll: true });
				active = state;
				if (state && carousel) {
					const track = replacement?.querySelector('.post-bases-track');
					track?.addEventListener('scroll', () => {
						const selected = attachments[state.index];
						if (selected && post.attachments.includes(selected)) carousel.index = post.attachments.indexOf(selected);
					});
				}
			});
		}
		prompt(false);
		button.addEventListener('click', load);
		if (automatic) {
			panel.hidden = true;
			whenVisible(card, signal, load);
		}
	}
	return { carousel, inspectBody };
}

function renderHeader(card: HTMLElement, post: Post, options: PostCardOptions, budget: ReturnType<typeof createImageBudget>): void {
	const { displayName, username, published } = post;
	const header = card.createEl('header', { cls: 'post-bases-header' });
	if (options.showAvatar) renderAvatar(card, header, post, options.avatarSize, options.avatarRequest, budget);
	if (!options.showDisplayName && !username && !published) return;
	const identity = header.createDiv('post-bases-identity');
	if (options.showDisplayName) identity.createEl('strong', { text: displayName });
	if (username) identity.createSpan({ text: `@${username}` });
	if (published) identity.createSpan({ text: published, cls: 'post-bases-date' });
}

function noteText(text: string, images: PostImage[], pending: ReturnType<typeof externalImages>): string {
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
	const overflows = sample.scrollHeight > sample.clientHeight + 1;
	if (sample !== body) sample.remove();
	if (!overflows && toggle.matches(':focus')) {
		body.closest('article')?.querySelector<HTMLElement>('.post-bases-note')?.focus({ preventScroll: true });
	}
	toggle.hidden = !overflows;
	if (body.classList.contains('post-bases-markdown')) updateLinkFocus(body);
}
