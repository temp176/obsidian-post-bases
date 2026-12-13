import type { BasesAllOptions, BasesPropertyId, BasesViewConfig } from 'obsidian';

const USE_DEFAULTS = 'postUseDefaults';

const fields = {
	displayName: { key: 'postDisplayName', label: 'Display name', fallback: 'note.author' },
	username: { key: 'postUsername', label: 'Username', fallback: 'note.username' },
	published: { key: 'postPublished', label: 'Published', fallback: 'note.published' },
	body: { key: 'postBody', label: 'Body', fallback: 'note.description' },
	source: { key: 'postSource', label: 'Source', fallback: 'note.source' },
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
	return options;
}

export function getPropertyMapping(config: BasesViewConfig): PropertyMapping {
	const useDefaults = config.get(USE_DEFAULTS) !== false;

	function resolve(field: keyof typeof fields): BasesPropertyId | null {
		const { key, fallback } = fields[field];
		const selected = config.getAsPropertyId(key);
		// Never substitute a default for an invalid saved selection.
		if (selected !== null || !useDefaults || config.get(key) != null) return selected;
		return fallback;
	}

	return {
		displayName: resolve('displayName'),
		username: resolve('username'),
		published: resolve('published'),
		body: resolve('body'),
		source: resolve('source'),
	};
}
