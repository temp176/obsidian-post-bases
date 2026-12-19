import { setIcon } from 'obsidian';
import type { Post, PostImage } from '../models/Post';
import { type Candidate, type ImageBudget, whenVisible } from '../utils/externalImages';
import { bindImageRequest } from './imageRequest';
import type { ImageLayout } from '../views/viewOptions';

let carouselId = 0;

export interface CarouselState {
	index: number;
}

export interface MediaOptions {
	layout: ImageLayout;
	openImage: (trigger: HTMLButtonElement, images: PostImage[], index: number, noteLabel: string) => void;
	closeImage: (gallery: HTMLElement) => void;
	previous: CarouselState | undefined;
}

interface ExternalMedia {
	candidates: Candidate[];
	signal: AbortSignal;
	budget: ImageBudget;
	automatic: boolean;
}

export function renderAttachments(card: HTMLElement, post: Post, options: MediaOptions, external?: ExternalMedia) {
	const { noteLabel, notePath } = post;
	const attachments = external?.candidates.length
		? [...post.attachments, ...external.candidates].sort((a, b) => (a.offset ?? -1) - (b.offset ?? -1))
		: post.attachments;
	const count = attachments.length;
	if (!count) return;

	const carousel = count > 1 && options.layout === 'carousel';
	const gallery = card.createDiv('post-bases-attachments');
	const track = gallery.createDiv(carousel ? 'post-bases-track' : 'post-bases-media-grid');
	track.dataset.count = String(count);
	const state = carousel ? { index: Math.min(options.previous?.index ?? 0, count - 1) } : undefined;
	const controls: HTMLButtonElement[] = [];
	const ready: (PostImage | undefined)[] = [];
	const pending: (() => void)[] = [];
	let hint: HTMLElement | undefined;
	let owner: HTMLButtonElement | undefined;
	attachments.forEach((attachment, index) => {
		const tile = track.createDiv('post-bases-attachment');
		const title = `${noteLabel} · ${index + 1} / ${count}`;
		const makeButton = (cls: string) => {
			const button = tile.createEl('button', {
				cls, attr: { type: 'button', 'data-note-path': notePath, 'data-slide-action': `preview-${index}` },
			});
			if (state && state.index !== index) button.tabIndex = -1;
			controls[index] = button;
			let startX = 0;
			let startY = 0;
			let dragged = false;
			button.addEventListener('pointerdown', event => {
				startX = event.clientX;
				startY = event.clientY;
				dragged = false;
			});
			button.addEventListener('pointermove', event => {
				if (event.buttons && Math.hypot(event.clientX - startX, event.clientY - startY) > 6) dragged = true;
			});
			button.addEventListener('pointercancel', () => { dragged = true; });
			button.addEventListener('click', event => {
				if (event.detail && dragged) event.stopImmediatePropagation();
			});

			return button;
		};
		function previewImage(item: PostImage, image: HTMLImageElement) {
			const preview = makeButton('post-bases-preview');
			preview.setAttribute('aria-haspopup', 'dialog');
			preview.setAttribute('aria-label', `View image ${title}`);
			preview.appendChild(image);
			ready[index] = item;
			preview.addEventListener('click', () => {
				const images = ready.filter((value): value is PostImage => !!value);
				const position = images.indexOf(item);
				if (position >= 0) options.openImage(preview, images, position, noteLabel);
			});
			return preview;
		}

		const image = createEl('img');
		image.draggable = false;
		image.decoding = 'async';
		if ('src' in attachment) {
			image.loading = 'lazy';
			image.alt = `Attachment ${index + 1}: ${attachment.name}`;
			const preview = previewImage(attachment, image);
			image.addEventListener('error', () => {
				ready[index] = undefined;
				options.closeImage(preview);
				if (count === 1) gallery.remove();
				else tile.setText('Image unavailable');
			}, { once: true });
			image.src = attachment.src;
			return;
		}
		if (!external) return;
		const { signal, budget, automatic } = external;
		const { url } = attachment;
		const button = makeButton('post-bases-image-request');
		const icon = button.createSpan({ attr: { 'aria-hidden': 'true' } });
		const label = button.createSpan({ attr: { role: 'status' } });
		const host = button.createSpan({ cls: 'post-bases-image-host', text: url.host });
		const showHost = () => {
			if (hint) hint.hidden = true;
			if (host.scrollWidth <= host.clientWidth) return;
			hint ??= gallery.createSpan({ cls: 'post-bases-host-hint', attr: { 'aria-hidden': 'true' } });
			owner = button;
			hint.setText(url.host);
			hint.hidden = false;
		};
		const hideHost = () => {
			if (owner !== button || !hint) return;
			hint.hidden = true;
			owner = undefined;
		};
		button.addEventListener('focus', showHost);
		button.addEventListener('mouseenter', showHost);
		button.addEventListener('mouseleave', hideHost);
		button.addEventListener('blur', hideHost);

		function show(text: string, symbol: string, disabled = false) {
			setIcon(icon, symbol);
			label.setText(text);
			button.setAttribute('aria-disabled', String(disabled));
		}
		const load = bindImageRequest(button, {
			url, signal, budget, automatic, kind: 'attachment', show,
			display(item, onError) {
				image.alt = `Attachment ${index + 1}: ${item.name}`;
				image.src = item.src;
				void image.decode().then(() => {
					if (signal.aborted || !button.isConnected) return;
					const focused = button.matches(':focus');
					hideHost();
					button.remove();
					const preview = previewImage(item, image);
					if (focused) preview.focus({ preventScroll: true });
				}, onError);
			},
		});
		if (automatic) pending.push(load);
	});
	if (external && pending.length) whenVisible(card, external.signal, () => pending.forEach(start => start()));
	if (!state) return;

	gallery.addClass('post-bases-carousel');
	gallery.setAttribute('role', 'group');
	gallery.setAttribute('aria-roledescription', 'carousel');
	// An aria-label on the whole carousel also triggers Obsidian's hover tooltip.
	const heading = gallery.createSpan({ text: `Attachments for ${noteLabel}` });
	heading.id = 'post-bases-carousel-' + String(++carouselId);
	heading.hidden = true;
	gallery.setAttribute('aria-labelledby', heading.id);
	track.tabIndex = -1;
	const counter = gallery.createSpan({ cls: 'post-bases-counter', attr: { role: 'status' } });
	const dots = gallery.createDiv({ cls: 'post-bases-dots', attr: { 'aria-hidden': 'true' } });
	const markers = Array.from({ length: Math.min(count, 7) }, () => dots.createSpan());
	let current = state.index;

	function button(action: 'previous' | 'next', icon: string) {
		const label = action === 'previous' ? 'Previous image' : 'Next image';
		const control = gallery.createEl('button', {
			cls: 'post-bases-arrow',
			attr: {
				type: 'button', 'data-slide-action': action, 'data-note-path': notePath,
				'aria-label': `${label} for ${noteLabel}`,
			},
		});
		setIcon(control, icon);
		control.addEventListener('click', () => move(action === 'previous' ? -1 : 1));
		return control;
	}

	const previous = button('previous', 'chevron-left');
	const next = button('next', 'chevron-right');
	const update = (index: number) => {
		const old = controls[current];
		const nextPreview = controls[index];
		if (old) old.tabIndex = -1;
		if (nextPreview) nextPreview.tabIndex = 0;
		if (old?.matches(':focus') && old !== nextPreview) {
			(nextPreview?.isConnected ? nextPreview : next).focus({ preventScroll: true });
		}
		current = index;
		counter.setText(`${index + 1} / ${count}`);
		previous.setAttribute('aria-disabled', String(index === 0));
		next.setAttribute('aria-disabled', String(index === count - 1));
		const start = Math.max(0, Math.min(index - 3, count - markers.length));
		markers.forEach((marker, i) => marker.toggleClass('is-active', start + i === index));
		state.index = index;
	};

	// Dividing the whole strip avoids accumulating rounding errors across narrow slides.
	function slideWidth(): number {
		return track.scrollWidth / count;
	}

	function move(delta: number) {
		const index = current + delta;
		if (index < 0 || index >= count) return;
		track.scrollLeft = index * slideWidth();
		update(index);
	}

	gallery.addEventListener('keydown', event => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		event.stopPropagation();
		move(event.key === 'ArrowLeft' ? -1 : 1);
	});
	track.addEventListener('scroll', () => {
		const width = slideWidth();
		if (!width) return;
		const index = Math.round(track.scrollLeft / width);
		if (index !== current && index >= 0 && index < count) update(index);
	}, { passive: true });
	update(current);
	if (current > 0) {
		// Wait until all cards have been inserted before measuring slide widths.
		track.win.requestAnimationFrame(() => {
			if (track.isConnected) track.scrollLeft = current * slideWidth();
		});
	}
	return state;
}
