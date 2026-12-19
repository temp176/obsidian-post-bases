import { Modal, setIcon, type App } from 'obsidian';
import type { PostImage } from '../models/Post';

export class PostImageModal extends Modal {
	constructor(
		app: App,
		readonly trigger: HTMLButtonElement,
		private images: PostImage[],
		private index: number,
		private title: string,
		private closed: () => void,
	) {
		super(app);
		this.shouldRestoreSelection = false;
	}

	onOpen(): void {
		this.modalEl.addClass('post-bases-image-modal');
		this.setTitle(this.title);
		const controls = this.contentEl.createDiv('post-bases-image-controls');
		const frame = controls.createDiv('post-bases-image-frame');
		this.showImage(frame);
		if (this.images.length < 2) return;

		const previous = controls.createEl('button', {
			cls: 'post-bases-arrow',
			attr: { type: 'button', 'data-slide-action': 'previous', 'aria-label': 'Previous image' },
		});
		const counter = controls.createSpan({ cls: 'post-bases-counter', attr: { role: 'status' } });
		const next = controls.createEl('button', {
			cls: 'post-bases-arrow',
			attr: { type: 'button', 'data-slide-action': 'next', 'aria-label': 'Next image' },
		});
		setIcon(previous, 'chevron-left');
		setIcon(next, 'chevron-right');

		const update = () => {
			counter.setText(`${this.index + 1} / ${this.images.length}`);
			previous.setAttribute('aria-disabled', String(this.index === 0));
			next.setAttribute('aria-disabled', String(this.index === this.images.length - 1));
		};
		const move = (delta: number) => {
			if (!this.images[this.index + delta]) return;
			this.index += delta;
			this.showImage(frame);
			update();
		};
		previous.addEventListener('click', () => move(-1));
		next.addEventListener('click', () => move(1));
		this.scope.register([], 'ArrowLeft', () => {
			move(-1);
			return false;
		});
		this.scope.register([], 'ArrowRight', () => {
			move(1);
			return false;
		});
		update();
	}

	private showImage(frame: HTMLElement): void {
		const current = this.images[this.index];
		if (!current) return;
		frame.empty();
		const image = frame.createEl('img', { attr: { alt: current.name } });
		image.addEventListener('error', () => {
			if (image.isConnected) frame.setText('Image unavailable');
		}, { once: true });
		image.src = current.src;
	}

	onClose(): void {
		this.contentEl.empty();
		this.closed();
	}
}
