import { statusColors, validColor, type StatusPreset } from '../utils/statusPresets';
import type { BasesAllOptions, BasesPropertyId, BasesViewConfig } from 'obsidian';

const ENABLE_TAG_EDITING = 'postEnableTagEditing';
const ENABLE_STATUS_EDITING = 'postEnableStatusEditing';
const ENABLE_FAVORITE_EDITING = 'postEnableFavoriteEditing';
const STATUS_APPEARANCE = 'postStatusAppearance';
export const STATUS_PRESET = 'postStatusPreset';
const STATUS_OPTIONS = 'postStatusOptions';
const USE_DEFAULTS = 'postUseDefaults';
const AVATAR_SIZE = 'postAvatarSize';
const IMAGE_SIZE = 'postImageSize';
const IMAGE_FIT = 'postImageFit';
const imageSizes = { 'extra-small': 'Extra small', small: 'Small', medium: 'Medium', large: 'Large' };
const IMAGE_LAYOUT = 'postImageLayout';
const IMAGE_SOURCE = 'postImageSource';
const imageSources = {
	property: 'Property',
	body: 'Note body',
	fallback: 'Property or note body',
	both: 'Both',
};
const CARD_HEIGHT = 'postCardHeight';
const COLUMNS = 'postColumns';
const DEFAULT_COLUMNS = 'three';
const BODY_SOURCE = 'postBodySource';
const BODY_LINES = 'postBodyLines';
const bodyLineOptions = {
	three: '3 lines',
	five: '5 lines',
	ten: '10 lines',
	fifteen: '15 lines',
	twenty: '20 lines',
	unlimited: 'Unlimited',
};
const DENSITY = 'postDensity';
const CARD_BORDER = 'postCardBorder';
const visibility = {
	displayName: { key: 'postShowDisplayName', displayName: 'Show display name' },
	username: { key: 'postShowUsername', displayName: 'Show username' },
	published: { key: 'postShowDate', displayName: 'Show date' },
	avatar: { key: 'postShowAvatar', displayName: 'Show avatar' },
	body: { key: 'postShowBody', displayName: 'Show body' },
	attachments: { key: 'postShowAttachments', displayName: 'Show attachments' },
	tags: { key: 'postShowTags', displayName: 'Show tags', default: false },
	favorite: { key: 'postShowFavorite', displayName: 'Show favorite', default: false },
	status: { key: 'postShowStatus', displayName: 'Show status', default: false },
	source: { key: 'postShowSource', displayName: 'Show source' },
};

const avatarSize = { min: 24, max: 64, step: 4, default: 40 };
const columnOptions = { one: '1', two: '2', three: '3', four: '4', auto: 'Auto' };

export type ImageLayout = 'carousel' | 'grid';

const fields = {
	displayName: { key: 'postDisplayName', label: 'Display name', fallback: 'note.author' },
	username: { key: 'postUsername', label: 'Username', fallback: 'note.username' },
	published: { key: 'postPublished', label: 'Published', fallback: 'note.published' },
	body: { key: 'postBody', label: 'Body', fallback: 'note.description' },
	source: { key: 'postSource', label: 'Source', fallback: 'note.source' },
	avatar: { key: 'postAvatar', label: 'Avatar', fallback: 'note.avatar' },
	tags: { key: 'postTags', label: 'Tags', fallback: 'note.tags' },
	favorite: { key: 'postFavorite', label: 'Favorite', fallback: 'note.favorite' },
	status: { key: 'postStatus', label: 'Status', fallback: 'note.status' },
	attachments: { key: 'postAttachments', label: 'Attachments', fallback: 'note.images' },
} as const;

export type PropertyMapping = Record<keyof typeof fields, BasesPropertyId | null> & {
	useNoteBody: boolean;
	markdown: boolean;
	showAttachments: boolean;
	imageSource: keyof typeof imageSources;
};

function presetId(config: BasesViewConfig): string {
	const id = config.get(STATUS_PRESET);
	return id == null ? 'custom' : typeof id === 'string' ? id : 'none';
}

export function getViewOptions(config: BasesViewConfig, presets: readonly StatusPreset[] = []): BasesAllOptions[] {
	const options: BasesAllOptions[] = [{
		type: 'toggle',
		key: USE_DEFAULTS,
		displayName: 'Use defaults for unassigned fields',
		default: true,
	}];
	for (const { key, label, fallback } of Object.values(fields)) {
		options.push({
			type: 'property',
			key,
			displayName: label,
			shouldHide: () =>
				(key === fields.body.key && config.get(BODY_SOURCE) === 'note') ||
				(key === fields.attachments.key && config.get(IMAGE_SOURCE) === 'body'),
			placeholder: `Unassigned (default: ${fallback.slice('note.'.length)})`,
		});
	}
	options.push({
		type: 'group',
		displayName: 'Avatar',
		items: [
			{
				type: 'slider',
				key: AVATAR_SIZE,
				displayName: 'Avatar size',
				...avatarSize,
			},
		],
	});
	options.push({
		type: 'group',
		displayName: 'Body',
		items: [
			{
				type: 'dropdown',
				key: BODY_SOURCE,
				displayName: 'Body source',
				options: { property: 'Property', note: 'Note' },
				default: 'property',
			},
			{
				type: 'dropdown',
				key: 'postBodyFormat',
				displayName: 'Body format',
				options: { markdown: 'Markdown', plain: 'Plain text' },
				default: 'markdown',
				shouldHide: () => config.get(BODY_SOURCE) !== 'note',
			},
			{
				type: 'dropdown',
				key: BODY_LINES,
				displayName: 'Body lines',
				options: bodyLineOptions,
				default: 'five',
			},
		],
	});
	options.push({
		type: 'group',
		displayName: 'Attachments',
		items: [{
			type: 'dropdown',
			key: IMAGE_SOURCE,
			displayName: 'Image source',
			options: imageSources,
			default: 'property',
		}, {
			type: 'dropdown',
			key: IMAGE_LAYOUT,
			displayName: 'Image layout',
			options: { carousel: 'Carousel', grid: 'Grid' },
			default: 'carousel',
		}, {
			type: 'dropdown',
			key: IMAGE_SIZE,
			displayName: 'Image size',
			options: imageSizes,
			default: 'medium',
		}, {
			type: 'dropdown',
			key: IMAGE_FIT,
			displayName: 'Image fit',
			options: { crop: 'Crop', fit: 'Fit' },
			default: 'crop',
		}],
	});
	options.push({
		type: 'group',
		displayName: 'Layout',
		items: [
			{ type: 'dropdown', key: COLUMNS, displayName: 'Columns', options: columnOptions, default: DEFAULT_COLUMNS },
			{
				type: 'dropdown',
				key: CARD_HEIGHT,
				displayName: 'Card height',
				options: { equal: 'Equal', natural: 'Natural' },
				default: 'equal',
			},
			{
				type: 'dropdown',
				key: DENSITY,
				displayName: 'Density',
				options: { normal: 'Normal', compact: 'Compact' },
				default: 'normal',
			},
			{ type: 'toggle', key: CARD_BORDER, displayName: 'Card border', default: true },
		],
	});
	options.push({
		type: 'group',
		displayName: 'Visibility',
		items: Object.values(visibility).map(option => ({ type: 'toggle', default: true, ...option })),
	});
	options.push({
		type: 'group',
		displayName: 'Editing',
		items: [
			{ type: 'toggle', key: ENABLE_TAG_EDITING, displayName: 'Enable tag editing', default: false },
			{ type: 'toggle', key: ENABLE_STATUS_EDITING, displayName: 'Enable status editing', default: false },
			{ type: 'toggle', key: ENABLE_FAVORITE_EDITING, displayName: 'Enable favorite editing', default: false },
		],
	});
	options.push(statusGroup(config, presets));
	return options;
}

function statusGroup(config: BasesViewConfig, presets: readonly StatusPreset[]): BasesAllOptions {
	const id = presetId(config);
	const choices: Record<string, string> = {
		none: 'None',
		...Object.fromEntries(presets.map(p => [p.id, p.name])),
		custom: 'Custom (this view)',
	};
	if (!Object.prototype.hasOwnProperty.call(choices, id) && id !== '__proto__') choices[id] = `Missing preset (${id})`;
	const hideCustom = () => presetId(config) !== 'custom';
	return {
		type: 'group',
		displayName: 'Status',
		items: [
			{ type: 'dropdown', key: STATUS_PRESET, displayName: 'Status preset', options: choices, default: 'custom' },
			{
				type: 'dropdown', key: STATUS_APPEARANCE, displayName: 'Appearance',
				options: { default: 'Default', dot: 'Dot', pill: 'Colored pill' }, default: 'default',
			},
			{ type: 'multitext', key: STATUS_OPTIONS, displayName: 'Status options', default: [], shouldHide: hideCustom },
			...getStatusOptions(config).map(name => ({
				type: 'dropdown' as const, key: colorKey(name), displayName: name,
				options: statusColors, default: 'default', shouldHide: hideCustom,
			})),
		],
	};
}

export function getBodyLines(config: BasesViewConfig): number {
	switch (config.get(BODY_LINES)) {
		case 'three': return 3;
		case 'ten': return 10;
		case 'fifteen': return 15;
		case 'twenty': return 20;
		case 'unlimited': return 0;
		default: return 5;
	}
}

export function getLayout(config: BasesViewConfig) {
	const size = config.get(IMAGE_SIZE);
	return {
		imageSize: typeof size === 'string' && Object.keys(imageSizes).includes(size) ? size : 'medium',
		imageFit: config.get(IMAGE_FIT) === 'fit' ? 'fit' : 'crop',
		columns: getColumns(config),
		equalHeight: config.get(CARD_HEIGHT) !== 'natural',
		compact: config.get(DENSITY) === 'compact',
		border: config.get(CARD_BORDER) !== false,
	};
}

function getColumns(config: BasesViewConfig): keyof typeof columnOptions {
	const value = config.get(COLUMNS);
	return value === 'one' || value === 'two' || value === 'three' || value === 'four' || value === 'auto'
		? value : DEFAULT_COLUMNS;
}

export function getAvatarSize(config: BasesViewConfig): number {
	const size = config.get(AVATAR_SIZE);
	const { min, max, step } = avatarSize;
	return typeof size === 'number' && size >= min && size <= max && (size - min) % step === 0
		? size
		: avatarSize.default;
}

export function getImageLayout(config: BasesViewConfig): ImageLayout {
	return config.get(IMAGE_LAYOUT) === 'grid' ? 'grid' : 'carousel';
}

export function getPropertyMapping(config: BasesViewConfig): PropertyMapping & { showDisplayName: boolean } {
	const useDefaults = config.get(USE_DEFAULTS) !== false;

	function resolve(field: keyof typeof fields): BasesPropertyId | null {
		const { key, fallback } = fields[field];
		const selected = config.getAsPropertyId(key);
		// Never substitute a default for an invalid saved selection.
		if (selected !== null || !useDefaults || config.get(key) != null) return selected;
		return fallback;
	}

	// An unassigned display name still falls back to the file name unless explicitly hidden.
	const showDisplayName = config.get(visibility.displayName.key) !== false;
	const showBody = config.get(visibility.body.key) !== false;
	const useNoteBody = showBody && config.get(BODY_SOURCE) === 'note';
	const showAttachments = config.get(visibility.attachments.key) !== false;
	const source = config.get(IMAGE_SOURCE);
	const imageSource = source === 'body' || source === 'fallback' || source === 'both' ? source : 'property';
	return {
		showAttachments,
		imageSource,
		showDisplayName,
		displayName: showDisplayName ? resolve('displayName') : null,
		username: config.get(visibility.username.key) === false ? null : resolve('username'),
		published: config.get(visibility.published.key) === false ? null : resolve('published'),
		useNoteBody,
		markdown: useNoteBody && config.get('postBodyFormat') !== 'plain',
		body: showBody && !useNoteBody ? resolve('body') : null,
		tags: config.get(visibility.tags.key) === true ? resolve('tags') : null,
		favorite: config.get(visibility.favorite.key) === true ? resolve('favorite') : null,
		status: config.get(visibility.status.key) === true ? resolve('status') : null,
		source: config.get(visibility.source.key) === false ? null : resolve('source'),
		// Skip hidden fields for this render without changing the saved selections.
		avatar: config.get(visibility.avatar.key) === false ? null : resolve('avatar'),
		attachments: showAttachments && imageSource !== 'body' ? resolve('attachments') : null,
	};
}

export function getEditing(config: BasesViewConfig, mapping = getPropertyMapping(config), presets: readonly StatusPreset[] = []) {
	const id = presetId(config);
	const preset = presets.find(p => p.id === id);
	function writableName(id: BasesPropertyId | null) {
		if (!id?.startsWith('note.')) return;
		const name = id.slice('note.'.length);
		if (!name || name !== name.trim() || /[\p{Cc}]/u.test(name) || name in Object.prototype) return;
		return name;
	}

	const tags = config.get(ENABLE_TAG_EDITING) === true ? writableName(mapping.tags) : undefined;
	const status = (id === 'custom' || preset) && config.get(ENABLE_STATUS_EDITING) === true ? writableName(mapping.status) : undefined;
	const favorite = config.get(ENABLE_FAVORITE_EDITING) === true ? writableName(mapping.favorite) : undefined;
	// A missing property must not be initialized as two different types.
	const names = [tags, status, favorite].map(name => name?.toLowerCase());
	function unique(name?: string) {
		if (!name) return;
		const key = name.toLowerCase();
		return names.indexOf(key) === names.lastIndexOf(key) ? name : undefined;
	}
	function scalar(name?: string) {
		return name && !['tags', 'aliases', 'cssclasses'].includes(name.toLowerCase()) ? unique(name) : undefined;
	}
	return {
		tags: unique(tags),
		status: scalar(status),
		favorite: scalar(favorite),
		options: id === 'custom' ? getStatusOptions(config) : preset?.statuses.map(s => s.value) ?? [],
	};
}

function getStatusOptions(config: BasesViewConfig): string[] {
	const raw = config.get(STATUS_OPTIONS);
	const options = new Set<string>();
	if (Array.isArray(raw)) {
		for (const value of raw) {
			if (typeof value === 'string' && value.trim()) options.add(value.trim());
		}
	}
	return [...options];
}

// Keep keys stable across reordering and safe for arbitrary names, including dots and underscores.
function colorKey(name: string): string {
	return 'postStatusColor_' + name.replace(/[^a-zA-Z0-9]/gu, char => `_${char.codePointAt(0)?.toString(16)}_`);
}

export interface StatusAppearance {
	style: 'default' | 'dot' | 'pill';
	colors: ReadonlyMap<string, string>;
}

export function getStatusAppearance(config: BasesViewConfig, options: string[], presets: readonly StatusPreset[] = []): StatusAppearance {
	const style = config.get(STATUS_APPEARANCE);
	const colors = new Map<string, string>();
	if (style !== 'dot' && style !== 'pill') return { style: 'default', colors };
	const id = presetId(config);
	if (id !== 'custom') {
		for (const { value, color } of presets.find(p => p.id === id)?.statuses ?? []) {
			if (color !== 'default') colors.set(value, color);
		}
		return { style, colors };
	}
	for (const name of options) {
		const color = config.get(colorKey(name));
		if (validColor(color) && color !== 'default') {
			colors.set(name, color);
		}
	}
	return { style, colors };
}
