import { BooleanValue, DateValue, ListValue, StringValue, TagValue, UrlValue, type App, type BasesEntry, type BasesPropertyId, type Value } from 'obsidian';
import { resolveBodyImages, resolveImages } from './images';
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

function readTags(value: Value | null): string[] {
	if (!value) return [];
	const tags = new Set<string>();
	function add(item: Value) {
		if (!(item instanceof TagValue) && !isPlainText(item)) return;
		const tag = item.toString().trim().replace(/^#+/, '').trim();
		if (tag) tags.add(tag);
	}
	if (value instanceof ListValue) {
		for (let i = 0; i < value.length(); i++) add(value.get(i));
	} else {
		add(value);
	}
	return [...tags];
}

function readSourceUrl(value: Value | null): string | undefined {
	if (!(value instanceof UrlValue) && !isPlainText(value)) return undefined;
	return webUrl(value.toString());
}

export function webUrl(raw: string): string | undefined {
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
	allowExternalAvatar: boolean,
): Post {
	const read = (id: BasesPropertyId | null) => id === null ? null : entry.getValue(id);
	const displayName = readText(read(mapping.displayName));
	const username = readText(read(mapping.username));
	const published = read(mapping.published);
	const favorite = read(mapping.favorite);
	const attachmentValue = read(mapping.attachments);
	const attachments = mapping.attachments === null
		? []
		: Array.from(resolveImages(app, entry.file.path, attachmentValue));
	// A view can use the same property for both the gallery and the avatar.
	let avatar: string | undefined;
	let externalAvatar: URL | undefined;
	if (mapping.avatar !== null) {
		const value = mapping.avatar === mapping.attachments ? attachmentValue : read(mapping.avatar);
		const count = value instanceof ListValue ? value.length() : 1;
		for (let i = 0; i < count; i++) {
			const item = value instanceof ListValue ? value.get(i) : value;
			const url = allowExternalAvatar ? readSourceUrl(item) : undefined;
			if (url?.startsWith('https://')) {
				externalAvatar = new URL(url);
				break;
			}
			// The gallery omits URLs, so its first item may come after an external avatar.
			avatar = mapping.avatar === mapping.attachments && !(value instanceof ListValue)
				? attachments[0]?.src
				: resolveImages(app, entry.file.path, item).next().value?.src;
			if (avatar) break;
		}
	}
	const { imageSource, showAttachments } = mapping;
	const useBodyImages = showAttachments && (imageSource === 'body' || imageSource === 'both' ||
		(imageSource === 'fallback' && attachments.length === 0));
	if (useBodyImages) {
		for (const image of resolveBodyImages(app, entry.file)) attachments.push(image);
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
		tags: readTags(read(mapping.tags)),
		favorite: favorite instanceof BooleanValue ? favorite.isTruthy() : undefined,
		status: readText(read(mapping.status))?.trim(),
		sourceUrl: readSourceUrl(read(mapping.source)),
		avatar,
		externalAvatar,
		useNoteBody: mapping.useNoteBody,
		useBodyImages,
		attachments,
	};
}
