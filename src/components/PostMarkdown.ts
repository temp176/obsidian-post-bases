import { webUrl } from '../utils/properties';

// Keep all content inline so the same line clamp works for both formats.
// Never pass note HTML or embeds to a renderer that can start downloads.
export function renderMarkdownPreview(body: HTMLElement, text: string, openNote: (target: string) => void): void {
	body.empty();
	body.addClass('post-bases-markdown');
	let fence = '';
	for (const line of text.split(/\r?\n/)) {
		const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
		if (fence) {
			if (marker?.startsWith(fence) && line.trim() === marker) {
				fence = '';
				continue;
			}
		} else if (marker) {
			fence = marker;
			continue;
		}
		if (body.hasChildNodes()) body.append('\n');
		if (fence || /^(?: {4}|\t)/.test(line)) {
			body.createEl('code', { text: line });
			continue;
		}
		const heading = /^ {0,3}(#{1,6})\s+/.exec(line);
		const parent = heading ? body.createEl('strong', {
			attr: { role: 'heading', 'aria-level': String(heading[1]?.length) },
		}) : line.startsWith('> ') ? body.createSpan({ cls: 'post-bases-quote' }) : body;
		const content = line.slice(heading?.[0].length ?? 0).replace(/^> /, '').replace(/^( {0,3})[-+*]\s+/, '$1• ');
		inline(parent, content, openNote);
	}
}

function inline(parent: HTMLElement, line: string, openNote: (target: string) => void): void {
	const tokens = /`([^`]+)`|!?\[\[([^[\]|#]+)(?:\|([^[\]]+))?\]\]|!?\[([^[\]]+)\]\(([^()\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*|\b__([^_]+)__\b|\b_([^_]+)_\b/g;
	let start = 0;
	for (const match of line.matchAll(tokens)) {
		const [raw, code, target, alias, label, url, bold, italic, strong, emphasis] = match;
		parent.append(line.slice(start, match.index));
		start = match.index + raw.length;
		if (raw.startsWith('!')) parent.append(raw);
		else if (code) parent.createEl('code', { text: code });
		else if (target) {
			const link = parent.createEl('a', { text: alias ?? target, attr: { role: 'link', tabindex: '0' } });
			link.addEventListener('click', () => openNote(target));
			link.addEventListener('keydown', event => {
				if (event.key === 'Enter') {
					event.preventDefault();
					openNote(target);
				}
			});
		} else if (url) {
			const href = webUrl(url);
			if (href) parent.createEl('a', { text: label, attr: { href, target: '_blank', rel: 'noopener noreferrer' } });
			else parent.append(raw);
		} else if (bold || strong) parent.createEl('strong', { text: bold ?? strong });
		else parent.createEl('em', { text: italic ?? emphasis });
	}
	parent.append(line.slice(start));
}

export function updateLinkFocus(body: HTMLElement): void {
	const bottom = body.classList.contains('is-clamped') ? body.getBoundingClientRect().bottom : Infinity;
	for (const link of Array.from(body.querySelectorAll('a'))) {
		link.tabIndex = link.getBoundingClientRect().top >= bottom ? -1 : 0;
	}
}
