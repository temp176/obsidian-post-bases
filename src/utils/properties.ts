import { DateValue, StringValue, UrlValue, type App, type BasesEntry, type BasesPropertyId, type Value } from 'obsidian';
import { resolveImages } from './images';
import type { Post } from '../models/Post';
import type { PropertyMapping } from '../views/viewOptions';

function isPlainText(value: Value | null): value is StringValue {
	// Links, images and other specialized values also extend StringValue.
	return value?.constructor === StringValue;
}

function readText(value: Value | null): string | undefined {
	if (!isPlainText(value)) return undefined;
	const text = value.toString();
	// Only use trim to check for blank text. Body indentation is significant.
	return text.trim() ? text : undefined;
}

function readSourceUrl(value: Value | null): string | undefined {
	if (!(value instanceof UrlValue) && !isPlainText(value)) return undefined;
	const raw = value.toString();
	// URL parsing can silently remove control characters or repair missing slashes.
	if (/[\p{Cc}\\]/u.test(raw)) return undefined;
	const text = raw.trim();
	if (!/^https?:\/\/[^/?#\s]/i.test(text) || /\s/.test(text)) return undefined;

	try {
		const url = new URL(text);
		if (!url.hostname || url.username || url.password) return undefined;
		return url.href;
	} catch {
		return undefined;
	}
}

export function toPost(
	entry: BasesEntry,
	noteLabel: string,
	mapping: PropertyMapping,
	app: App,
): Post {
	const read = (id: BasesPropertyId | null) => id === null ? null : entry.getValue(id);
	const displayName = readText(read(mapping.displayName));
	const username = readText(read(mapping.username));
	const published = read(mapping.published);
	const attachments = mapping.attachments === null
		? []
		: Array.from(resolveImages(app, entry.file.path, read(mapping.attachments)));
	// A view can use the same property for both the gallery and the avatar.
	let avatar: string | undefined;
	if (mapping.avatar !== null) {
		avatar = mapping.avatar === mapping.attachments
			? attachments[0]?.src
			: resolveImages(app, entry.file.path, read(mapping.avatar)).next().value?.src;
	}
	return {
		notePath: entry.file.path,
		noteLabel,
		displayName: displayName?.trim() ?? noteLabel,
		username: username?.trim().replace(/^@+/, '').trim() || undefined,
		published: published instanceof DateValue
			? published.toString().trim() || undefined
			: readText(published)?.trim(),
		body: readText(read(mapping.body)),
		sourceUrl: readSourceUrl(read(mapping.source)),
		avatar,
		attachments,
	};
}
