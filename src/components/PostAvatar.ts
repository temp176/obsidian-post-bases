import { setIcon } from 'obsidian';
import type { Post } from '../models/Post';
import { type createImageBudget, loadExternalImages, whenVisible } from '../utils/externalImages';

export function renderAvatar(
	card: HTMLElement, header: HTMLElement, post: Post, size: number,
	request: { signal: AbortSignal; automatic: boolean } | undefined,
	budget: ReturnType<typeof createImageBudget>,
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
	const panel = card.createDiv('post-bases-external post-bases-avatar-request');
	const button = panel.createEl('button', {
		text: 'Load avatar once', attr: { type: 'button', 'data-note-path': post.notePath },
	});
	const status = panel.createSpan({ text: url.host, attr: { role: 'status' } });
	panel.hidden = automatic;
	function finish() {
		if (button.matches(':focus')) card.querySelector<HTMLElement>('.post-bases-note')?.focus({ preventScroll: true });
		panel.remove();
	}
	function failed() {
		if (signal.aborted) return;
		panel.hidden = false;
		button.removeAttribute('aria-disabled');
		button.setText('Retry avatar');
		status.setText(`Avatar unavailable · ${url?.host}`);
		if (!budget.remaining) {
			button.remove();
			status.setText('External image download limit reached.');
		}
	}
	const load = () => {
		if (signal.aborted || button.hasAttribute('aria-disabled')) return;
		button.setAttribute('aria-disabled', 'true');
		button.setText('Loading…');
		void loadExternalImages(card.win, [{ url }], signal, budget).then(([image]) => {
			if (signal.aborted || !card.isConnected) return;
			if (image?.src) display(image.src, finish, failed);
			else failed();
		});
	};
	button.addEventListener('click', load);
	if (automatic) whenVisible(card, signal, load);
}
