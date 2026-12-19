import { getFrontMatterInfo } from 'obsidian';
import type { PostImage } from '../models/Post';

export interface Candidate {
	markup: string;
	offset: number;
	url: URL;
}

interface Fence {
	marker: string;
	containers: ('>' | number)[];
}

// Expand tabs only for block detection. Image offsets use the original line.
function blockLine(line: string): string {
	if (!line.includes('\t')) return line;
	let extra = 0;
	return line.replace(/^[ \t>+*\d.)-]+/, prefix => prefix.replace(/\t/g, (_, index: number) => {
		const width = 4 - (index + extra) % 4;
		extra += width - 1;
		return ' '.repeat(width);
	}));
}

function codeStart(line: string): Fence | 'indented' | undefined {
	const containers: Fence['containers'] = [];
	let rest = line;
	while (rest) {
		if (rest.startsWith('    ')) return 'indented';
		const marker = /^ {0,3}(\x60{3,}|~{3,})/.exec(rest)?.[1];
		if (marker) return { marker, containers };
		const prefix = /^ {0,3}(?:> ?|(?:[-+*]|\d{1,9}[.)]) +)/.exec(rest)?.[0];
		if (!prefix) return;
		// With five or more spaces, only the first belongs to the list marker.
		if (prefix.endsWith('     ')) return 'indented';
		containers.push(prefix.includes('>') ? '>' : prefix.length);
		rest = rest.slice(prefix.length);
	}
	return;
}

// A quote or list can end before its closing fence.
function fenceContent(line: string, fence: Fence): string | undefined {
	let rest = line;
	for (const container of fence.containers) {
		if (container === '>') {
			const quote = /^ {0,3}> ?/.exec(rest)?.[0];
			if (!quote) return;
			rest = rest.slice(quote.length);
		} else {
			if (!rest.trim()) return '';
			if (!rest.startsWith(' '.repeat(container))) return;
			rest = rest.slice(container);
		}
	}
	return rest;
}

// Only accept simple, inline Markdown images outside code and comments.
export function externalImages(text: string): Candidate[] {
	const result: Candidate[] = [];
	let fence: Fence | undefined;
	let comment = '';
	let ticks = 0;
	let offset = getFrontMatterInfo(text).contentStart;
	for (const raw of text.slice(offset).split('\n')) {
		const start = offset;
		offset += raw.length + 1;
		const line = raw.replace(/\r$/, '');
		const block = blockLine(line);
		if (fence) {
			const content = fenceContent(block, fence);
			if (content !== undefined) {
				const closing = /^ {0,3}(\x60{3,}|~{3,})[ \t]*$/.exec(content)?.[1];
				if (closing?.startsWith(fence.marker)) fence = undefined;
				continue;
			}
			fence = undefined;
		}
		if (!line.trim()) ticks = 0;
		if (!comment) {
			const code = codeStart(block);
			if (code === 'indented') continue;
			if (code) {
				fence = code;
				ticks = 0;
				continue;
			}
		}
		const image = /!\[[^[\]\\]*\]\((https:\/\/[^()\s\\\p{Cc}<>]+)\)/iyu;
		for (let i = 0; i < line.length; i++) {
			if (comment) {
				const end = line.indexOf(comment, i);
				if (end < 0) break;
				i = end + comment.length - 1;
				comment = '';
			} else if (line[i] === '\x60') {
				const first = i;
				while (line[i + 1] === '\x60') i++;
				const size = i - first + 1;
				if (!ticks || ticks === size) ticks = ticks ? 0 : size;
			} else if (ticks) continue;
			else if (line[i] === '\\') i++;
			else if (line.startsWith('<!--', i) || line.startsWith('%%', i)) {
				comment = line[i] === '%' ? '%%' : '-->';
				i += comment === '%%' ? 1 : 3;
			} else if (line.startsWith('![', i)) {
				image.lastIndex = i;
				const match = image.exec(line);
				const target = match?.[1];
				if (!match || !target || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(target)) continue;
				try {
					const url = new URL(target);
					if (url.hostname && !url.username && !url.password) result.push({ offset: start + i, url, markup: match[0] });
				} catch {
					// A malformed image should not hide later images.
				}
				i = image.lastIndex - 1;
			}
		}
	}
	return result;
}

const limit = 10 * 1024 * 1024;

export interface ImageBudget {
	remaining: number;
	active: number;
	queue: (() => void)[];
	exhausted: Set<() => void>;
}

export function createImageBudget(): ImageBudget {
	return { remaining: 3 * limit, active: 0, queue: [], exhausted: new Set<() => void>() };
}

export function whenVisible(card: HTMLElement, signal: AbortSignal, load: () => void): void {
	const Observer = card.ownerDocument.defaultView?.IntersectionObserver ?? IntersectionObserver;
	const observer = new Observer(entries => {
		if (signal.aborted || !entries.some(entry => entry.isIntersecting)) return;
		observer.disconnect();
		load();
	});
	signal.addEventListener('abort', () => observer.disconnect(), { once: true });
	observer.observe(card);
}

export interface DownloadedImage extends PostImage {
	release: () => void;
}

export async function loadExternalImage(
	win: Window, url: URL, signal: AbortSignal, budget: ImageBudget,
): Promise<DownloadedImage | undefined> {
	// Avatar, manual requests and automatic downloads share two slots per card.
	if (budget.active < 2) budget.active++;
	else await new Promise<void>(resolve => budget.queue.push(resolve));
	try {
		if (!signal.aborted && budget.remaining) return await download(win, url, signal, budget);
		return undefined;
	} finally {
		const next = budget.queue.shift();
		if (next) next();
		else budget.active--;
	}
}

async function download(
	win: Window, url: URL, signal: AbortSignal, budget: ImageBudget,
): Promise<DownloadedImage | undefined> {
	const controller = new AbortController();
	const stop = () => controller.abort();
	signal.addEventListener('abort', stop, { once: true });
	const timeout = win.setTimeout(stop, 15000);
	try {
		// requestUrl lacks redirect, credential and streaming controls.
		const response = await win.fetch(url.href, {
			credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
			cache: 'no-store', signal: controller.signal,
		});
		const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
		if (!response.ok || !response.body || !type || !/^image\/(avif|bmp|gif|jpeg|png|webp)$/.test(type)) return;
		const reader = response.body.getReader();
		const chunks: BlobPart[] = [];
		let size = 0;
		let complete = false;
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) {
				complete = true;
				break;
			}
			size += chunk.value.byteLength;
			const available = budget.remaining;
			budget.remaining = Math.max(0, available - chunk.value.byteLength);
			if (available && !budget.remaining) budget.exhausted.forEach(notify => notify());
			if (size > limit || chunk.value.byteLength > available) break;
			chunks.push(new Uint8Array(chunk.value));
		}
		if (!controller.signal.aborted && complete && size) {
			const src = URL.createObjectURL(new Blob(chunks, { type }));
			const release = () => {
				signal.removeEventListener('abort', release);
				URL.revokeObjectURL(src);
			};
			signal.addEventListener('abort', release, { once: true });
			return { src, name: url.hostname, release };
		}
		return undefined;
	} catch {
		// Keep a failed slot in its original position.
		return;
	} finally {
		stop();
		win.clearTimeout(timeout);
		signal.removeEventListener('abort', stop);
	}
}
