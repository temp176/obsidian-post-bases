import type { BasesEntry, BasesEntryGroup } from 'obsidian';
import type { GridMetrics } from './gridLayout';

export interface IndexedPost {
	entry: BasesEntry;
	groupKey: string;
	hasGroupKey: boolean;
	noteLabel: string;
}

export function postKey(post: IndexedPost): string {
	return JSON.stringify([post.hasGroupKey, post.groupKey, post.entry.file.path]);
}

export interface IndexedGroup {
	groupKey: string;
	hasGroupKey: boolean;
	startIndex: number;
	endIndex: number;
	element?: HTMLElement;
	heading?: HTMLHeadingElement;
	list?: HTMLUListElement;
	metrics?: GridMetrics;
	rowOffsets: number[];
	rowHeights: number[];
}

export function buildPostIndex(groupedData: BasesEntryGroup[]) {
	const posts: IndexedPost[] = [];
	const groups: IndexedGroup[] = [];
	const notePathsByName = new Map<string, Set<string>>();
	// Build a lightweight index so rendering can skip entries without rescanning groups.
	// Bases replaces its entries on update, so this index is rebuilt here each time.
	for (const group of groupedData) {
		const hasGroupKey = group.hasKey();
		const groupKey = hasGroupKey ? group.key?.toString() ?? '' : '';
		const startIndex = posts.length;
		for (const entry of group.entries) {
			const { file } = entry;
			if (file.extension.toLowerCase() !== 'md') continue;
			posts.push({ entry, groupKey, hasGroupKey, noteLabel: '' });
			const paths = notePathsByName.get(file.basename) ?? new Set<string>();
			paths.add(file.path);
			notePathsByName.set(file.basename, paths);
		}
		if (posts.length > startIndex) {
			groups.push({
				groupKey,
				hasGroupKey,
				startIndex,
				endIndex: posts.length,
				rowOffsets: [],
				rowHeights: [],
			});
		}
	}
	for (const post of posts) {
		const { basename, parent } = post.entry.file;
		post.noteLabel = notePathsByName.get(basename)?.size === 1
			? basename
			: `${basename} (${parent?.path || '/'})`;
	}
	return { posts, groups };
}

export function findGroupForIndex(groups: IndexedGroup[], index: number): IndexedGroup | undefined {
	let low = 0;
	let high = groups.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		const group = groups[middle];
		if (group && index >= group.endIndex) low = middle + 1;
		else high = middle;
	}
	const group = groups[low];
	return group && index >= group.startIndex && index < group.endIndex ? group : undefined;
}
