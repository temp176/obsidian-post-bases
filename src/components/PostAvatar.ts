import { setIcon } from 'obsidian';
import type { Post } from '../models/Post';
import { type ImageBudget, whenVisible } from '../utils/externalImages';
import { bindImageRequest } from './imageRequest';

let avatarStatusId = 0;

export function renderAvatar(
	card: HTMLElement, header: HTMLElement, post: Post, size: number,
	request: { signal: AbortSignal; automatic: boolean } | undefined,
	budget: ImageBudget,
): void {
	const avatar = header.createDiv({ cls: 'post-bases-avatar', attr: { 'aria-hidden': 'true' } });
	avatar.style.setProperty('--post-bases-avatar-size', `${size}px`);
	const placeholder = avatar.createSpan({ cls: 'post-bases-avatar-placeholder' });
	setIcon(placeholder, 'user-round');

	function display(src: string, ready?: () => void, failed?: () => void) {
		const image = avatar.createEl('img', {
			attr: { alt: '', loading: 'lazy', decoding: 'async' },
		});
		image.addEventListener('load', () => {
			placeholder.addClass('is-hidden');
			ready?.();
		}, { once: true });
		image.addEventListener('error', () => {
			image.remove();
			failed?.();
		}, { once: true });
		image.src = src;
	}
	if (post.avatar) return display(post.avatar);
	const url = post.externalAvatar;
	if (!request || !url) return;
	const { signal, automatic } = request;
	avatar.removeAttribute('aria-hidden');
	placeholder.remove();
	const button = avatar.createEl('button', {
		cls: 'post-bases-avatar-request',
		attr: { type: 'button', 'data-note-path': post.notePath },
	});
	const icon = button.createSpan({ attr: { 'aria-hidden': 'true' } });
	const status = header.createSpan({ cls: 'post-bases-avatar-status', attr: { role: 'status' } });
	// Obsidian also shows aria-label as a tooltip on hover.
	status.id = 'post-bases-avatar-' + String(++avatarStatusId);
	button.setAttribute('aria-labelledby', status.id);
	const host = url.host;
	function show(label: string, symbol: string, disabled = false) {
		setIcon(icon, symbol);
		button.setAttribute('aria-disabled', String(disabled));
		status.setText(label + ' · ' + host);
	}
	function finish() {
		if (signal.aborted || !card.isConnected) return;
		if (button.matches(':focus')) card.querySelector<HTMLElement>('.post-bases-note')?.focus({ preventScroll: true });
		button.remove();
		status.remove();
		avatar.setAttribute('aria-hidden', 'true');
	}
	const load = bindImageRequest(button, {
		url, signal, budget, automatic, kind: 'avatar', show,
		display: (item, onError) => display(item.src, finish, onError),
	});
	if (automatic) whenVisible(card, signal, load);
}
