import { Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { PostBasesView, POSTS_VIEW_TYPE } from './views/PostBasesView';
import { getViewOptions } from './views/viewOptions';

export type ExternalMode = 'never' | 'ask' | 'automatic';

function readMode(value: unknown): ExternalMode {
	return value === 'automatic' || value === 'never' ? value : 'ask';
}

export default class PostBasesPlugin extends Plugin {
	private readonly views = new Set<PostBasesView>();
	mode: ExternalMode = 'automatic';

	async onload(): Promise<void> {
		const data: unknown = await this.loadData();
		if (data && typeof data === 'object' && 'externalImages' in data) {
			this.mode = readMode(data.externalImages);
		}
		this.addSettingTab(new PostsSettings(this));
		const registered = this.registerBasesView(POSTS_VIEW_TYPE, {
			name: 'Posts',
			icon: 'lucide-layout-grid',
			options: getViewOptions,
			factory: (controller, containerEl) => {
				const view = new PostBasesView(controller, containerEl, this.mode);
				this.views.add(view);
				view.register(() => this.views.delete(view));
				return view;
			},
		});

		if (!registered) {
			new Notice(`Bases is disabled. Enable it, then disable and re-enable ${this.manifest.name}.`);
		}
	}

	async changeMode(mode: ExternalMode): Promise<void> {
		await this.saveData({ externalImages: mode });
		this.mode = mode;
		for (const view of this.views) view.setExternalMode(mode);
	}
}

class PostsSettings extends PluginSettingTab {
	constructor(private readonly posts: PostBasesPlugin) {
		super(posts.app, posts);
	}

	private readonly nameLabel = 'External images';
	private readonly description = 'Applies to all views of this plugin in this vault. Automatic contacts avatar and note image hosts when cards enter view, even with the default avatar property. Hosts receive your IP address and the requested URL, including query parameters.';

	getSettingDefinitions() {
		return [{
			name: this.nameLabel,
			desc: this.description,
			render: (setting: Setting) => this.addModeControl(setting),
		}];
	}

	// Obsidian 1.12 uses the imperative settings API.
	display(): void {
		this.containerEl.empty();
		this.addModeControl(new Setting(this.containerEl).setName(this.nameLabel).setDesc(this.description));
	}

	private addModeControl(setting: Setting): void {
		setting
			.addDropdown(dropdown => dropdown
				.addOptions({ never: 'Never', ask: 'Ask', automatic: 'Automatic' })
				.setValue(this.posts.mode)
				.onChange(async value => {
					dropdown.setDisabled(true);
					try {
						await this.posts.changeMode(readMode(value));
					} catch {
						dropdown.setValue(this.posts.mode);
						new Notice('Could not update external image settings.');
					} finally {
						dropdown.setDisabled(false);
					}
				}));
	}
}
