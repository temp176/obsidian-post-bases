import { setIcon } from 'obsidian';
import type { Post } from '../models/Post';
import type { ImageLayout } from '../views/viewOptions';

export interface MediaOptions {
	layout: ImageLayout;
	index: number;
	onChange: (index: number) => void;
}

export function renderAttachments(card: HTMLElement, post: Post, options: MediaOptions) {
	const { attachments, noteLabel, notePath } = post;
	const count = attachments.length;
	if (!count) return;

	const carousel = count > 1 && options.layout === 'carousel';
	const gallery = card.createDiv('post-bases-attachments');
	const track = gallery.createDiv(carousel ? 'post-bases-track' : 'post-bases-media-grid');
	track.dataset.count = String(count);
	let widestImage = 0;
	attachments.forEach(({ src, name }, index) => {
		const tile = track.createDiv('post-bases-attachment');
		const image = tile.createEl('img', {
			attr: { alt: `Attachment ${index + 1}: ${name}`, loading: 'lazy', decoding: 'async' },
		});
		if (carousel) {
			// Keep a common slide width without stretching small images across the card.
			image.addEventListener('load', () => {
				if (image.naturalWidth <= widestImage) return;
				widestImage = image.naturalWidth;
				gallery.style.setProperty('--post-bases-media-width', `${widestImage}px`);
			}, { once: true });
		}
		image.addEventListener('error', () => {
			if (count === 1) gallery.remove();
			else tile.setText('Image unavailable');
		}, { once: true });
		image.src = src;
	});
	if (!carousel) return;

	gallery.addClass('post-bases-carousel');
	gallery.setAttribute('role', 'group');
	gallery.setAttribute('aria-roledescription', 'carousel');
	gallery.setAttribute('aria-label', `Attachments for ${noteLabel}`);
	track.tabIndex = -1;
	const counter = gallery.createSpan({ cls: 'post-bases-counter', attr: { role: 'status' } });
	const dots = gallery.createDiv({ cls: 'post-bases-dots', attr: { 'aria-hidden': 'true' } });
	const markers = Array.from({ length: Math.min(count, 7) }, () => dots.createSpan());
	let current = Math.min(options.index, count - 1);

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
	function update(index: number) {
		current = index;
		counter.setText(`${index + 1} / ${count}`);
		previous.setAttribute('aria-disabled', String(index === 0));
		next.setAttribute('aria-disabled', String(index === count - 1));
		const start = Math.max(0, Math.min(index - 3, count - markers.length));
		markers.forEach((marker, i) => marker.toggleClass('is-active', start + i === index));
		options.onChange(index);
	}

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
	return { previous, next };
}
