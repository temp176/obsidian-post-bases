import { getFrontMatterInfo } from 'obsidian';
import type { PostImage } from '../models/Post';

interface Candidate {
	markup: string;
	offset: number;
	url: URL;
}

// Only accept simple, inline Markdown images outside code and comments.
export function externalImages(text: string): Candidate[] {
	const result: Candidate[] = [];
	let fence = '';
	let comment = '';
	let ticks = 0;
	let offset = getFrontMatterInfo(text).contentStart;
	for (const raw of text.slice(offset).split('\n')) {
		const start = offset;
		offset += raw.length + 1;
		const line = raw.replace(/\r$/, '');
		const marker = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1];
		if (fence) {
			if (marker?.startsWith(fence) && line.trim() === marker) fence = '';
			continue;
		}
		if (!comment && marker) {
			fence = marker;
			ticks = 0;
			continue;
		}
		if (!line.trim()) ticks = 0;
		if (/^( {4}| *\t)/.test(line)) continue;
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

export function createImageBudget() {
	return { remaining: 3 * limit };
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

export async function loadExternalImages(
	win: Window, candidates: { url: URL; offset?: number; markup?: string }[], signal: AbortSignal, budget: ReturnType<typeof createImageBudget>,
): Promise<PostImage[]> {
	const images: PostImage[] = [];
	let cursor = 0;
	async function worker() {
		while (!signal.aborted && cursor < candidates.length) {
			const index = cursor++;
			const candidate = candidates[index];
			if (!candidate) continue;
			const { url, offset, markup } = candidate;
			const image = { name: url.hostname, offset, markup, src: '' };
			images[index] = image;
			if (budget.remaining <= 0) continue;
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
				if (!response.ok || !response.body || !type || !/^image\/(avif|bmp|gif|jpeg|png|webp)$/.test(type)) continue;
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
					if (size > limit || chunk.value.byteLength > available) break;
					chunks.push(new Uint8Array(chunk.value));
				}
				if (!controller.signal.aborted && complete && size) {
					image.src = URL.createObjectURL(new Blob(chunks, { type }));
					signal.addEventListener('abort', () => URL.revokeObjectURL(image.src), { once: true });
				}
			} catch {
				// Keep a failed slot in its original position.
				continue;
			} finally {
				stop();
				win.clearTimeout(timeout);
				signal.removeEventListener('abort', stop);
			}
		}
	}
	await Promise.all([worker(), worker()]);
	return images;
}
