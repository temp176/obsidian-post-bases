import { getAllTags, type App, type TFile } from 'obsidian';
import type { getEditing } from '../views/viewOptions';

type Editing = ReturnType<typeof getEditing>;
type Properties = Record<string, unknown>;

interface Target {
	file: TFile;
	path: string;
	name: string;
}

export type TagTarget = Target & { kind: 'tags'; initial: string[] };
export type StatusTarget = Target & { kind: 'status'; initial: string | null | undefined; options: string[] };
export type FavoriteTarget = Target & { kind: 'favorite'; initial: boolean | null | undefined };
type EditTarget = TagTarget | StatusTarget | FavoriteTarget;

export class EditError extends Error {}

export function normalizeTag(input: string): string | undefined {
	const tag = input.trim().replace(/^#/, '');
	// Keep hierarchy separators between nonempty segments. Allow Unicode marks and emoji.
	if (/^\p{N}+$/u.test(tag) || tag.split('/').some(part =>
		!/^[-_\p{L}\p{N}\p{M}\p{So}\u200d\p{Emoji_Modifier}]+$/u.test(part))) return;
	return tag;
}

export function tagKey(tag: string): string {
	return tag.trim().replace(/^#/, '').normalize().toLowerCase();
}

function validTags(value: unknown): value is string[] {
	return Array.isArray(value) && value.every(tag =>
		typeof tag === 'string' && tag.trim() === tag && normalizeTag(tag) !== undefined);
}

function ambiguous(properties: Properties, name: string): boolean {
	return Object.keys(properties).some(key => key !== name && key.toLowerCase() === name.toLowerCase());
}

// Only offer edits for known, compatible frontmatter. Bases display values may be lossy.
export function editTarget(file: TFile, properties: Properties, editing: Editing, kind: 'tags'): TagTarget | undefined;
export function editTarget(file: TFile, properties: Properties, editing: Editing, kind: 'status'): StatusTarget | undefined;
export function editTarget(file: TFile, properties: Properties, editing: Editing, kind: 'favorite'): FavoriteTarget | undefined;
export function editTarget(
	file: TFile, properties: Properties, editing: Editing, kind: EditTarget['kind'],
): EditTarget | undefined {
	const name = editing[kind];
	if (!name || ambiguous(properties, name)) return;
	const value = properties[name];
	const target = { file, path: file.path, name };
	if (kind === 'tags') {
		const tags = value ?? [];
		if (validTags(tags)) return { ...target, kind, initial: [...tags] };
	} else if (kind === 'favorite') {
		if (value == null || typeof value === 'boolean') return { ...target, kind, initial: value };
	} else if (value == null || typeof value === 'string') {
		return { ...target, kind, initial: value, options: editing.options };
	}
	return undefined;
}

export function tagSuggestions(app: App, name: string): string[] {
	const standard = name.toLowerCase() === 'tags';
	const tags = new Map<string, string>();
	for (const file of app.vault.getMarkdownFiles()) {
		const cache = app.metadataCache.getFileCache(file);
		if (!cache) continue;
		const values: unknown = standard
			? getAllTags(cache) : cache.frontmatter?.[name];
		if (!Array.isArray(values)) continue;
		for (const value of values) {
			const tag = typeof value === 'string' && normalizeTag(value);
			if (!tag) continue;
			const key = tagKey(tag);
			if (!tags.has(key)) tags.set(key, tag);
		}
	}
	return [...tags.values()].sort((a, b) => a.localeCompare(b));
}

export function mergeTags(current: unknown, initial: string[], draft: string[]): string[] {
	const latest = current ?? [];
	if (!validTags(latest) || !validTags(draft)) {
		throw new EditError('Invalid tag list. Check the note and try again.');
	}
	const before = new Set(initial.map(tagKey));
	const after = new Set(draft.map(tagKey));
	const result = latest.filter(tag => !before.has(tagKey(tag)) || after.has(tagKey(tag)));
	const present = new Set(result.map(tagKey));
	for (const tag of draft) {
		const key = tagKey(tag);
		if (!before.has(key) && !present.has(key)) {
			result.push(tag.replace(/^#/, ''));
			present.add(key);
		}
	}
	return result;
}

const writing = new WeakSet<TFile>();
const unchanged = new Error('No pending changes');

export async function saveProperty(
	app: App, target: EditTarget, draft: string[] | string | boolean | undefined, settings: () => Editing,
): Promise<void> {
	const { file, path, name, kind } = target;
	function checkTarget() {
		if (file.extension.toLowerCase() !== 'md' || file.path !== path || app.vault.getFileByPath(path) !== file) {
			throw new EditError('The note was moved or deleted. Reopen it to continue.');
		}
		const current = settings();
		if (current[kind] !== name || (kind === 'status' && draft !== undefined &&
			(typeof draft !== 'string' || !target.options.includes(draft) || !current.options.includes(draft)))) {
			throw new EditError('Check the editing settings and reopen the editor.');
		}
	}

	checkTarget();
	if (writing.has(file)) throw new EditError('Already saving this note. Please try again.');
	writing.add(file);
	try {
		await app.fileManager.processFrontMatter(file, (properties: Properties) => {
			checkTarget();
			if (!properties || typeof properties !== 'object' || Array.isArray(properties) || ambiguous(properties, name)) {
				throw new EditError('Check the note properties and try again.');
			}
			const current = properties[name];
			if (target.kind === 'tags') {
				if (!Array.isArray(draft)) throw new EditError('Expected a list of tags.');
				const merged = mergeTags(current, target.initial, draft);
				// Abort serialization if another editor already applied the same changes.
				if (current == null ? !merged.length : Array.isArray(current) &&
					current.length === merged.length && merged.every((tag, i) => current[i] === tag)) {
					throw unchanged;
				}
				properties[name] = merged;
			} else if (target.kind === 'favorite') {
				const next = current !== true;
				if (current !== target.initial || (current != null && typeof current !== 'boolean') || draft !== next) {
					throw new EditError('The favorite state changed. Review the note before trying again.');
				}
				properties[name] = next;
			} else {
				if (current !== target.initial) {
					throw new EditError('The status changed. Reopen the editor to review the new value.');
				}
				if (draft === undefined) delete properties[name];
				else properties[name] = draft;
			}
		});
	} catch (error) {
		if (error !== unchanged) throw error;
	} finally {
		writing.delete(file);
	}
}
