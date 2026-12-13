import { ImageValue, LinkValue, ListValue, normalizePath, parseLinktext, StringValue, type App, type Value } from 'obsidian';
import type { PostImage } from '../models/Post';

const IMAGE_EXTENSIONS = new Set(['avif', 'bmp', 'gif', 'jpeg', 'jpg', 'png', 'webp']);

export function* resolveImages(app: App, sourcePath: string, value: Value | null): Generator<PostImage, void> {
	if (!value) return;
	if (value instanceof ListValue) {
		for (let index = 0; index < value.length(); index++) {
			const resource = resolveSingleImage(app, sourcePath, value.get(index));
			if (resource) yield resource;
		}
		return;
	}

	const image = resolveSingleImage(app, sourcePath, value);
	if (image) yield image;
}

function resolveSingleImage(app: App, sourcePath: string, value: Value): PostImage | undefined {
	try {
		const path = getImagePath(value);
		if (!path || !isSafePath(path)) return undefined;

		const vaultPath = resolveVaultPath(app, sourcePath, path);
		if (!vaultPath) return undefined;
		// Only a file registered in the current vault can supply an image URI.
		const file = app.vault.getFileByPath(vaultPath);
		if (!file || file.path !== vaultPath || file.vault !== app.vault) return undefined;
		if (!IMAGE_EXTENSIONS.has(file.extension.toLowerCase())) return undefined;

		const src = app.vault.getResourcePath(file);
		return src ? { src, name: file.name } : undefined;
	} catch {
		// A failed lookup must not prevent the remaining attachments from rendering.
		return undefined;
	}
}

function getImagePath(value: Value): string | undefined {
	const isLink = value instanceof LinkValue || value instanceof ImageValue;
	if (!isLink && value.constructor !== StringValue) return undefined;
	const raw = value.toString();
	if (/\p{Cc}/u.test(raw)) return undefined;
	const text = raw.trim();
	if (!isLink) return text;

	const prefix = value instanceof ImageValue ? '![[' : '[[';
	if (!text.startsWith(prefix) || !text.endsWith(']]')) return undefined;
	const linktext = text.slice(prefix.length, -2);
	if (/[[\]]/u.test(linktext)) return undefined;
	const aliasSeparator = linktext.indexOf('|');
	const target = aliasSeparator < 0 ? linktext : linktext.slice(0, aliasSeparator);
	const { path, subpath } = parseLinktext(target);
	return subpath ? undefined : path;
}

function isSafePath(path: string): boolean {
	if (!path || /[\p{Cc}\\:?#[\]^%|!]/u.test(path)) return false;
	if (path.startsWith('/') || path.startsWith('~')) return false;
	const segments = path.split('/');
	if (segments.some(segment => segment === '')) return false;
	let relativePrefix = true;
	for (const segment of segments) {
		if (segment === '.' || segment === '..') {
			if (!relativePrefix) return false;
		} else {
			relativePrefix = false;
		}
	}
	return !relativePrefix;
}

function resolveVaultPath(app: App, sourcePath: string, path: string): string | undefined {
	if (path.startsWith('./') || path.startsWith('../')) {
		return resolveRelativePath(sourcePath, path);
	}

	if (path.includes('/')) return normalizePath(path);
	const candidate = app.metadataCache.getFirstLinkpathDest(path, sourcePath);
	return candidate?.vault === app.vault ? candidate.path : undefined;
}

function resolveRelativePath(sourcePath: string, path: string): string | undefined {
	const segments = sourcePath.split('/');
	segments.pop();

	for (const segment of path.split('/')) {
		if (segment === '.') continue;
		if (segment === '..') {
			if (segments.length === 0) return undefined;
			segments.pop();
			continue;
		}
		segments.push(segment);
	}

	return segments.length > 0 ? normalizePath(segments.join('/')) : undefined;
}
