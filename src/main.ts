import { Notice, Plugin } from 'obsidian';
import { PostBasesView, POSTS_VIEW_TYPE } from './views/PostBasesView';

export default class PostBasesPlugin extends Plugin {
	onload(): void {
		const registered = this.registerBasesView(POSTS_VIEW_TYPE, {
			name: 'Posts',
			icon: 'lucide-layout-grid',
			factory: (controller, containerEl) => new PostBasesView(controller, containerEl),
		});

		if (!registered) {
			new Notice(`Bases is disabled. Enable it, then disable and re-enable ${this.manifest.name}.`);
		}
	}
}
