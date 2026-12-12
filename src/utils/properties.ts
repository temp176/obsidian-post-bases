import { DateValue, StringValue, UrlValue, type BasesEntry, type Value } from 'obsidian';
import type { Post } from '../models/Post';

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

export function toPost(entry: BasesEntry, noteLabel: string): Post {
	const author = readText(entry.getValue('note.author'));
	const username = readText(entry.getValue('note.username'));
	const published = entry.getValue('note.published');
	return {
		notePath: entry.file.path,
		noteLabel,
		displayName: author?.trim() ?? noteLabel,
		username: username?.trim().replace(/^@+/, '').trim() || undefined,
		published: published instanceof DateValue
			? published.toString().trim() || undefined
			: readText(published)?.trim(),
		body: readText(entry.getValue('note.description')),
		sourceUrl: readSourceUrl(entry.getValue('note.source')),
	};
}
