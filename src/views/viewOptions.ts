import type { BasesAllOptions, BasesPropertyId, BasesViewConfig } from 'obsidian';

const USE_DEFAULTS = 'postUseDefaults';
const SHOW_AVATAR = 'postShowAvatar';
const AVATAR_SIZE = 'postAvatarSize';
const SHOW_ATTACHMENTS = 'postShowAttachments';
const IMAGE_LAYOUT = 'postImageLayout';
const COLUMNS = 'postColumns';
const DENSITY = 'postDensity';
const CARD_BORDER = 'postCardBorder';
const visibility = {
	displayName: { key: 'postShowDisplayName', displayName: 'Show display name' },
	username: { key: 'postShowUsername', displayName: 'Show username' },
	published: { key: 'postShowDate', displayName: 'Show date' },
	body: { key: 'postShowBody', displayName: 'Show body' },
	source: { key: 'postShowSource', displayName: 'Show source' },
};

const avatarSize = { min: 24, max: 64, step: 4, default: 40 };
const columnOptions = { one: '1', two: '2', three: '3', auto: 'Auto' };

export type ImageLayout = 'carousel' | 'grid';

const fields = {
	displayName: { key: 'postDisplayName', label: 'Display name', fallback: 'note.author' },
	username: { key: 'postUsername', label: 'Username', fallback: 'note.username' },
	published: { key: 'postPublished', label: 'Published', fallback: 'note.published' },
	body: { key: 'postBody', label: 'Body', fallback: 'note.description' },
	source: { key: 'postSource', label: 'Source', fallback: 'note.source' },
	avatar: { key: 'postAvatar', label: 'Avatar', fallback: 'note.avatar' },
	attachments: { key: 'postAttachments', label: 'Attachments', fallback: 'note.images' },
} as const;

export type PropertyMapping = Record<keyof typeof fields, BasesPropertyId | null>;

export function getViewOptions(): BasesAllOptions[] {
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
			placeholder: `Unassigned (default: ${fallback.slice('note.'.length)})`,
		});
	}
	options.push({
		type: 'group',
		displayName: 'Avatar',
		items: [
			{
				type: 'toggle',
				key: SHOW_AVATAR,
				displayName: 'Show avatar',
				default: true,
			},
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
		displayName: 'Attachments',
		items: [{
			type: 'toggle',
			key: SHOW_ATTACHMENTS,
			displayName: 'Show attachments',
			default: true,
		}, {
			type: 'dropdown',
			key: IMAGE_LAYOUT,
			displayName: 'Image layout',
			options: { carousel: 'Carousel', grid: 'Grid' },
			default: 'carousel',
		}],
	});
	options.push({
		type: 'group',
		displayName: 'Layout',
		items: [
			{ type: 'dropdown', key: COLUMNS, displayName: 'Columns', options: columnOptions, default: 'one' },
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
		items: Object.values(visibility).map(option => ({ type: 'toggle', ...option, default: true })),
	});
	return options;
}

export function getLayout(config: BasesViewConfig) {
	return {
		columns: getColumns(config),
		compact: config.get(DENSITY) === 'compact',
		border: config.get(CARD_BORDER) !== false,
	};
}

function getColumns(config: BasesViewConfig): keyof typeof columnOptions {
	const value = config.get(COLUMNS);
	return value === 'two' || value === 'three' || value === 'auto' ? value : 'one';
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
	return {
		showDisplayName,
		displayName: showDisplayName ? resolve('displayName') : null,
		username: config.get(visibility.username.key) === false ? null : resolve('username'),
		published: config.get(visibility.published.key) === false ? null : resolve('published'),
		body: config.get(visibility.body.key) === false ? null : resolve('body'),
		source: config.get(visibility.source.key) === false ? null : resolve('source'),
		// Skip hidden fields for this render without changing the saved selections.
		avatar: config.get(SHOW_AVATAR) === false ? null : resolve('avatar'),
		attachments: config.get(SHOW_ATTACHMENTS) === false ? null : resolve('attachments'),
	};
}
