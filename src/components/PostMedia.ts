import { setIcon } from 'obsidian';
import type { Post, PostImage } from '../models/Post';
import type { ImageLayout } from '../views/viewOptions';

export interface CarouselState {
	index: number;
}

export interface MediaOptions {
	layout: ImageLayout;
	openImage: (trigger: HTMLButtonElement, images: PostImage[], index: number, noteLabel: string) => void;
	closeImage: (gallery: HTMLElement) => void;
	previous: CarouselState | undefined;
}

export function renderAttachments(card: HTMLElement, post: Post, options: MediaOptions) {
	const { attachments, noteLabel, notePath } = post;
	const count = attachments.length;
	if (!count) return;

	const carousel = count > 1 && options.layout === 'carousel';
	const gallery = card.createDiv('post-bases-attachments');
	const track = gallery.createDiv(carousel ? 'post-bases-track' : 'post-bases-media-grid');
	track.dataset.count = String(count);
	const state = carousel ? { index: Math.min(options.previous?.index ?? 0, count - 1) } : undefined;
	const previews: HTMLButtonElement[] = [];
	attachments.forEach((attachment, index) => {
		const { src, name } = attachment;
		const tile = track.createDiv('post-bases-attachment');
		if (!src) {
			tile.setText('Image unavailable');
			return;
		}
		const title = `${noteLabel} · ${index + 1} / ${count}`;
		const preview = tile.createEl('button', {
			cls: 'post-bases-preview',
			attr: {
				type: 'button', 'aria-label': `View image ${title}`, 'aria-haspopup': 'dialog',
				'data-note-path': notePath, 'data-slide-action': `preview-${index}`,
			},
		});
		if (carousel) preview.tabIndex = -1;
		previews[index] = preview;
		let startX = 0;
		let startY = 0;
		let dragged = false;
		preview.addEventListener('pointerdown', event => {
			startX = event.clientX;
			startY = event.clientY;
			dragged = false;
		});
		preview.addEventListener('pointermove', event => {
			if (event.buttons && Math.hypot(event.clientX - startX, event.clientY - startY) > 6) dragged = true;
		});
		preview.addEventListener('pointercancel', () => { dragged = true; });
		preview.addEventListener('click', event => {
			if (event.detail && dragged) return;
			const images = attachments.filter((_, i) => previews[i]?.isConnected);
			const position = previews.filter(button => button.isConnected).indexOf(preview);
			if (position >= 0) options.openImage(preview, images, position, noteLabel);
		});
		const image = preview.createEl('img', {
			attr: { draggable: 'false', alt: `Attachment ${index + 1}: ${name}`, loading: 'lazy', decoding: 'async' },
		});
		image.addEventListener('error', () => {
			options.closeImage(preview);
			if (count === 1) gallery.remove();
			else tile.setText('Image unavailable');
		}, { once: true });
		image.src = src;
	});
	if (!state) return;

	gallery.addClass('post-bases-carousel');
	gallery.setAttribute('role', 'group');
	gallery.setAttribute('aria-roledescription', 'carousel');
	gallery.setAttribute('aria-label', `Attachments for ${noteLabel}`);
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
		const old = previews[current];
		const nextPreview = previews[index];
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
