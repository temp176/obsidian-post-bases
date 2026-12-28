import { Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';
import { PostBasesView, POSTS_VIEW_TYPE } from './views/PostBasesView';
import { PresetStore, sameStatuses, type StatusPreset } from './utils/statusPresets';
import { PresetsModal, renderPresets } from './components/StatusPresets';
import { getViewOptions } from './views/viewOptions';

export type ExternalMode = 'never' | 'ask' | 'automatic';

function readMode(value: unknown): ExternalMode {
	return value === 'automatic' || value === 'never' ? value : 'ask';
}

export default class PostBasesPlugin extends Plugin {
	private readonly views = new Set<PostBasesView>();
	mode: ExternalMode = 'automatic';

	private store!: PresetStore;

	get presets() {
		return this.store.presets;
	}

	async changePreset(original: StatusPreset | undefined, draft?: StatusPreset): Promise<void> {
		await this.store.change(original, draft);
		// A rename only affects the next options panel, not the rendered cards.
		if (original && draft && sameStatuses(original, draft)) return;
		const id = original?.id ?? draft?.id;
		if (!id) return;
		for (const view of this.views) {
			try {
				view.refreshPreset(id);
			} catch {
				new Notice('Preset saved. Reopen the view to refresh it.');
			}
		}
	}

	async onload(): Promise<void> {
		let data: unknown;
		try {
			data = await this.loadData();
			this.store = new PresetStore(data, next => this.saveData(next));
		} catch {
			this.mode = 'never';
			this.store = new PresetStore({}, () => Promise.reject(new Error('Settings unavailable')));
			new Notice('Could not load plugin settings. External images and settings changes are disabled until reload.');
		}
		this.addCommand({
			id: 'manage-status-presets',
			name: 'Manage status presets',
			callback: () => new PresetsModal(this).open(),
		});
		if (data && typeof data === 'object' && 'externalImages' in data) {
			this.mode = readMode(data.externalImages);
		}
		this.addSettingTab(new PostsSettings(this));
		const registered = this.registerBasesView(POSTS_VIEW_TYPE, {
			name: 'Posts',
			icon: 'lucide-layout-grid',
			options: config => getViewOptions(config, this.presets),
			factory: (controller, containerEl) => {
				const view = new PostBasesView(controller, containerEl, this.mode, this);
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
		await this.store.update({ externalImages: mode });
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

	private readonly presetLabel = 'Status presets';
	private readonly presetDescription = 'Create reusable sets of status values and colors.';

	getSettingDefinitions() {
		return [{
			name: this.nameLabel,
			desc: this.description,
			render: (setting: Setting) => this.addModeControl(setting),
		}, {
			name: this.presetLabel,
			desc: this.presetDescription,
			render: (setting: Setting) => {
				setting.settingEl.addClass('post-bases-preset-setting');
				renderPresets(setting.controlEl.createDiv(), this.posts);
			},
		}];
	}

	// Obsidian 1.12 uses the imperative settings API.
	display(): void {
		this.containerEl.empty();
		this.addModeControl(new Setting(this.containerEl).setName(this.nameLabel).setDesc(this.description));
		new Setting(this.containerEl).setName(this.presetLabel).setDesc(this.presetDescription).setHeading();
		renderPresets(this.containerEl.createDiv(), this.posts);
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
