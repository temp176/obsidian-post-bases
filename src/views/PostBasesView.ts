import { PresetsModal, type PresetManager } from '../components/StatusPresets';
import { PostTagModal } from '../components/PostTagModal';
import { editTarget, saveProperty, type TagTarget } from '../utils/propertyEditing';
import { PostImageModal } from '../components/PostImageModal';
import type { ExternalMode } from '../main';
import { BasesView, Notice, Platform, type QueryController } from 'obsidian';
import { measureBody, previewHeight, renderPostCard } from '../components/PostCard';
import type { CarouselState } from '../components/PostMedia';
import { toPost } from '../utils/properties';
import {
	calculateRowHeights,
	calculateRowOffsets,
	findRowAtOffset,
	getColumnStart,
	readGridMetrics,
	sameGridMetrics,
	type GridMetrics,
} from './gridLayout';
import { buildPostIndex, findGroupForIndex, postKey, type IndexedGroup, type IndexedPost } from './postIndex';
import {
	getAvatarSize, getBodyLines, getEditing, getImageLayout, getLayout,
	getPropertyMapping, getStatusAppearance, STATUS_PRESET, type StatusAppearance,
} from './viewOptions';

interface BodySnapshot {
	mtime: number;
	size: number;
	text: string;
}

function placeColumn(item: HTMLElement, metrics: GridMetrics, column: number): void {
	item.style.setProperty('--post-bases-virtual-start', `${getColumnStart(metrics, column)}px`);
	item.style.setProperty('--post-bases-virtual-width', `${metrics.columnWidths[column] ?? 0}px`);
}

const statusSelect = '.post-bases-status-select';
const focusableSelector = 'a[href], select:enabled, button:not([hidden]):not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';
const footerRows = ['note-label', 'tags', 'actions'];

// Bases stores this ID in saved view configurations.
export const POSTS_VIEW_TYPE = 'post-bases-posts';

export class PostBasesView extends BasesView {
	readonly type = POSTS_VIEW_TYPE;
	private readonly containerEl: HTMLElement;
	private imageModal?: PostImageModal;
	private tagModal?: PostTagModal;
	private readonly expandedBodies = new Set<string>();
	private readonly pendingBodyFocus = new WeakSet<HTMLElement>();
	private readonly bodyWidths = new WeakMap<HTMLElement, number>();
	private readonly carousels = new Map<string, CarouselState>();

	private cardSettings?: {
		mapping: ReturnType<typeof getPropertyMapping>;
		editing: ReturnType<typeof getEditing>;
		statusAppearance: StatusAppearance;
		bodyLines: number;
		avatarSize: number;
		layout: ReturnType<typeof getImageLayout>;
	};
	private posts: IndexedPost[] = [];
	private groups: IndexedGroup[] = [];
	private readonly mountedPosts = new Map<number, HTMLLIElement>();
	private readonly bodySnapshots = new WeakMap<HTMLLIElement, BodySnapshot>();
	private readonly returningBodies = new Map<string, BodySnapshot>();
	private readonly cardTasks = new Map<number, AbortController>();
	private readonly bodyQueue = new Map<number, () => Promise<void>>();
	private activeReads = 0;
	private equalHeight = false;
	private readonly measuredHeights = new Map<number, number>();
	private readonly pendingHeights = new Map<number, number>();
	private resizeObserver: ResizeObserver;
	private resizeWindow: Window;
	private resizeFrame = 0;
	private pendingLayoutChange = false;
	private pendingRender = false;
	private hasRenderableSize = false;
	private viewportResizePending = false;
	private atEnd = false;
	private resizeAnchor?: { index: number; top: number };
	private readingPosition?: { index: number; top: number };
	private previousRows?: { metrics: GridMetrics; heights: Map<string, number> };
	private heightReleaseFrame = 0;
	private previousContainerHeight = 0;
	private previousContainerWidth = 0;

	constructor(controller: QueryController, parentEl: HTMLElement, private externalMode: ExternalMode, private presetManager: PresetManager) {
		super(controller);
		this.containerEl = parentEl.createDiv('post-bases-view');
		this.resizeWindow = this.containerEl.win;
		this.resizeObserver = this.createResizeObserver();
		this.resizeObserver.observe(this.containerEl);
		this.register(this.containerEl.onWindowMigrated(() => {
			this.releaseEmbedHeight();
			this.resizeWindow.cancelAnimationFrame(this.resizeFrame);
			this.resizeFrame = 0;
			this.resizeObserver.disconnect();
			this.resizeWindow = this.containerEl.win;
			this.resizeObserver = this.createResizeObserver();
			this.pendingHeights.clear();
			this.hasRenderableSize = false;
			this.resizeObserver.observe(this.containerEl);
			for (const group of this.groups) {
				if (group.heading) this.resizeObserver.observe(group.heading);
			}
			for (const item of this.mountedPosts.values()) {
				this.observeCard(item, true);
			}
		}));
		this.registerDomEvent(this.containerEl, 'scroll', () => {
			if (!this.containerEl.clientWidth || !this.containerEl.clientHeight) return;
			// Remember the edge before newly mounted images can extend the scroll area.
			const { scrollTop, clientHeight, scrollHeight } = this.containerEl;
			if (!this.viewportResizePending) {
				this.atEnd = scrollTop > 0 && scrollHeight - clientHeight - scrollTop <= 1;
			}
			this.renderVirtualWindow();
			// A scroll can arrive between measurement and the frame that applies it.
			if (this.resizeFrame) this.resizeAnchor = this.readingPosition;
		}, { passive: true });
		this.registerDomEvent(this.containerEl, 'click', event => {
			if (!(event.target as HTMLElement | null)?.closest('button.post-bases-manage-presets')) return;
			event.preventDefault();
			event.stopPropagation();
			new PresetsModal(presetManager, {
				current: () => this.config.get(STATUS_PRESET),
				apply: id => {
					if (!this.containerEl.isConnected || !presetManager.presets.some(p => p.id === id)) return false;
					this.config.set(STATUS_PRESET, id);
					return true;
				},
			}).open();
		});
		this.registerDomEvent(this.containerEl, 'keydown', event => this.onKeyDown(event));
		this.register(() => {
			this.tagModal?.close();
			this.releaseEmbedHeight();
			this.resizeObserver.disconnect();
			this.resizeWindow.cancelAnimationFrame(this.resizeFrame);
			this.clearCardTasks();
			this.expandedBodies.clear();
			this.containerEl.remove();
		});
	}

	// Ignore the extra footer spacing so a collapsed row can shrink again.
	private naturalHeight(item: HTMLElement, card = item.querySelector<HTMLElement>('.post-bases-card')): number {
		if (!card) return 0;
		const extra = this.equalHeight ? parseFloat(item.style.getPropertyValue('--post-bases-footer-space')) || 0 : 0;
		return card.offsetHeight - extra;
	}

	private observeCard(item: HTMLElement, observe: boolean): void {
		for (const target of Array.from(item.querySelectorAll('.post-bases-card, .post-bases-body[id]'))) {
			if (observe) this.resizeObserver.observe(target);
			else this.resizeObserver.unobserve(target);
		}
	}

	private measureBodyWidth(body: HTMLElement): void {
		const width = body.getBoundingClientRect().width;
		if (!width || this.bodyWidths.get(body) === width) return;
		this.bodyWidths.set(body, width);
		measureBody(body);
	}

	private measurePreviews(): void {
		if (this.cardSettings?.bodyLines) {
			for (const item of this.mountedPosts.values()) {
				const body = item.querySelector<HTMLElement>('.post-bases-body[id]');
				if (body) this.measureBodyWidth(body);
			}
		}
		if (this.equalHeight) this.alignCardRows();
	}

	private alignCardRows(): void {
		// Read all visible rows before writing spacing to avoid repeated layout.
		const rows = new Map<number, {
			slot: HTMLElement; header: number; body: number;
			footer: HTMLElement; heights: number[];
		}[]>();
		for (const [index, item] of this.mountedPosts) {
			const group = findGroupForIndex(this.groups, index);
			const slot = item.querySelector<HTMLElement>('.post-bases-body-slot');
			const footer = item.querySelector<HTMLElement>('.post-bases-footer');
			if (!slot || !footer || !group?.metrics) continue;
			const first = index - (index - group.startIndex) % group.metrics.columns;
			const row = rows.get(first) ?? [];
			// Measure unstretched children so tracks can shrink on reflow.
			const heights = footerRows.map(name => footer.querySelector<HTMLElement>(`.post-bases-${name}`)?.offsetHeight ?? 0);
			row.push({ slot, header: slot.offsetTop, body: previewHeight(slot), footer, heights });
			rows.set(first, row);
		}
		for (const row of rows.values()) {
			const header = Math.max(...row.map(entry => entry.header));
			const body = Math.max(...row.map(entry => entry.body));
			const tracks = footerRows.map((name, index) => {
				const height = Math.max(...row.map(entry => entry.heights[index] ?? 0));
				if (!height) return '0px';
				return name === 'actions' ? `${height}px` : `calc(${height}px + var(--size-4-1, 4px))`;
			}).join(' ');
			for (const entry of row) {
				entry.footer.style.gridTemplateRows = tracks;
				entry.slot.style.paddingTop = `${header - entry.header}px`;
				entry.slot.style.paddingBottom = `${body - entry.body}px`;
			}
		}
	}

	private createResizeObserver(): ResizeObserver {
		const Observer = this.containerEl.ownerDocument.defaultView?.ResizeObserver ?? ResizeObserver;
		return new Observer(entries => this.onContainerResize(entries));
	}

	private onContainerResize(entries: ResizeObserverEntry[]): void {
		if (!this.posts.length) return;
		if (this.containerEl.clientWidth === 0 || this.containerEl.clientHeight === 0) {
			this.hasRenderableSize = false;
			this.pendingRender = true;
			this.viewportResizePending = true;
			this.atEnd = false;
			this.resizeAnchor = undefined;
			return;
		}
		if (!this.groups[0]?.list) {
			this.createGroups();
			this.restoreReadingPosition();
			this.renderVirtualWindow();
			this.viewportResizePending = false;
			return;
		}
		let layoutChanged = false;
		let viewportChanged = false;
		for (const entry of entries) {
			if (entry.target === this.containerEl) {
				const widthChanged = entry.contentRect.width !== this.previousContainerWidth;
				const heightChanged = entry.contentRect.height !== this.previousContainerHeight;
				if (widthChanged || heightChanged) {
					viewportChanged = true;
					this.viewportResizePending = true;
					this.atEnd = false;
				}
				this.previousContainerHeight = entry.contentRect.height;
				if (widthChanged) {
					this.previousContainerWidth = entry.contentRect.width;
					layoutChanged = this.refreshAllGridMetrics() || layoutChanged;
				}
			} else if (entry.target.classList.contains('post-bases-group-heading')) {
				this.resizeAnchor ??= this.captureAnchor();
			}
		}
		for (const entry of entries) {
			if (entry.target === this.containerEl || entry.target.classList.contains('post-bases-group-heading')) continue;
			const card = entry.target as HTMLElement;
			const item = card.closest<HTMLLIElement>('[data-post-index]');
			if (!item) continue;
			const index = Number(item.dataset.postIndex);
			if (this.mountedPosts.get(index) === item) {
				if (card.classList.contains('post-bases-body')) {
					if (this.bodyWidths.get(card) !== entry.contentRect.width) this.scheduleResize();
					continue;
				}
				const height = this.naturalHeight(item, card);
				if (height > 0 && Math.abs(height - (this.pendingHeights.get(index) ?? this.measuredHeights.get(index) ?? 0)) >= 1) {
					this.resizeAnchor ??= this.captureAnchor();
					this.pendingHeights.set(index, height);
				}
			}
		}
		if (!this.hasRenderableSize) {
			this.hasRenderableSize = true;
			this.pendingRender = true;
			this.viewportResizePending = true;
			this.atEnd = false;
			layoutChanged = this.refreshAllGridMetrics() || layoutChanged;
			viewportChanged = true;
		}
		this.pendingLayoutChange ||= layoutChanged;
		if (!this.pendingHeights.size && !this.resizeAnchor && !this.pendingLayoutChange &&
			!this.pendingRender && !viewportChanged) return;
		this.scheduleResize();
	}

	private scheduleResize(): void {
		if (this.resizeFrame) return;
		this.resizeFrame = this.resizeWindow.requestAnimationFrame(() => {
			this.resizeFrame = 0;
			if (this.containerEl.clientWidth === 0 || this.containerEl.clientHeight === 0) {
				this.hasRenderableSize = false;
				this.pendingRender = true;
				this.viewportResizePending = true;
				this.atEnd = false;
				this.resizeAnchor = undefined;
				return;
			}
			const layoutNeedsRebuild = this.pendingLayoutChange;
			this.pendingLayoutChange = false;
			// Fixed footer tracks can hide wrapping changes from ResizeObserver.
			// Apply every new column width before measuring any mounted card.
			if (layoutNeedsRebuild) {
				for (const [index, item] of this.mountedPosts) {
					const group = findGroupForIndex(this.groups, index);
					if (!group?.metrics) continue;
					placeColumn(item, group.metrics, (index - group.startIndex) % group.metrics.columns);
				}
			}
			this.measurePreviews();
			const anchor = this.resizeAnchor ?? this.readingPosition;
			this.resizeAnchor = undefined;
			this.viewportResizePending = false;
			const changedGroups = new Set<IndexedGroup>();
			// A grid change can invalidate heights without changing a card's observed size.
			if (layoutNeedsRebuild || this.equalHeight) {
				for (const [index, item] of this.mountedPosts) {
					const height = this.naturalHeight(item);
					if (height) this.pendingHeights.set(index, height);
				}
			}
			for (const [index, height] of this.pendingHeights) {
				this.measuredHeights.set(index, height);
				const group = findGroupForIndex(this.groups, index);
				if (group) changedGroups.add(group);
			}
			this.pendingHeights.clear();
			if (layoutNeedsRebuild) this.rebuildAllOffsets();
			else for (const group of changedGroups) this.rebuildGroupOffsets(group);
			if (this.atEnd) {
				this.containerEl.scrollTop = this.containerEl.scrollHeight;
			} else if (anchor) {
				this.restoreReadingPosition(anchor);
			}
			this.renderVirtualWindow();
		});
	}

	// All group lists share the same container width and grid rules.
	private refreshAllGridMetrics(): boolean {
		const first = this.groups[0];
		if (!first?.list) return false;
		const metrics = readGridMetrics(first.list, this.containerEl.win);
		if (sameGridMetrics(first.metrics, metrics)) return false;
		if (first.metrics) this.resizeAnchor ??= this.captureAnchor();
		this.measuredHeights.clear();
		this.pendingHeights.clear();
		for (const group of this.groups) group.metrics = metrics;
		return true;
	}

	private captureAnchor(): { index: number; top: number } | undefined {
		const rootRect = this.containerEl.getBoundingClientRect();
		let anchor: { index: number; top: number } | undefined;
		for (const [index, item] of this.mountedPosts) {
			const rect = item.getBoundingClientRect();
			if (rect.bottom > rootRect.top && rect.top < rootRect.bottom &&
				(!anchor || rect.top - rootRect.top < anchor.top ||
					(rect.top - rootRect.top === anchor.top && index < anchor.index))) {
				anchor = { index, top: rect.top - rootRect.top };
			}
		}
		return anchor;
	}

	private restoreReadingPosition(anchor = this.readingPosition): void {
		const group = anchor && findGroupForIndex(this.groups, anchor.index);
		if (!anchor || !group?.list || !group.metrics) {
			this.containerEl.scrollTop = 0;
			return;
		}
		const row = Math.floor((anchor.index - group.startIndex) / group.metrics.columns);
		const listTop = group.list.getBoundingClientRect().top - this.containerEl.getBoundingClientRect().top;
		this.containerEl.scrollTop += listTop + (group.rowOffsets[row] ?? 0) - anchor.top;
	}

	private rebuildAllOffsets(): void {
		for (const group of this.groups) this.rebuildGroupOffsets(group);
	}

	private rebuildGroupOffsets(group: IndexedGroup): void {
		const list = group.list;
		const metrics = group.metrics;
		if (!list || !metrics) return;
		const count = group.endIndex - group.startIndex;
		group.rowHeights = calculateRowHeights(count, metrics.columns, this.measuredHeights, group.startIndex);
		group.rowOffsets = calculateRowOffsets(group.rowHeights, metrics.rowGap);
		list.style.blockSize = `${group.rowOffsets[group.rowHeights.length] ?? 0}px`;
	}

	private resetVirtualGeometry(): void {
		this.clearCardTasks();
		for (const group of this.groups) {
			if (group.heading) this.resizeObserver.unobserve(group.heading);
		}
		for (const item of this.mountedPosts.values()) {
			this.observeCard(item, false);
		}
		this.mountedPosts.clear();
		this.measuredHeights.clear();
		this.pendingHeights.clear();
		this.groups = [];
	}

	private createGroups(): void {
		const multipleGroups = this.data.groupedData.length > 1;
		for (const group of this.groups) {
			const element = this.containerEl.createDiv('post-bases-group');
			element.dataset.groupKey = group.groupKey;
			element.dataset.groupHasKey = String(group.hasGroupKey);
			group.element = element;
			if (multipleGroups || group.hasGroupKey) {
				group.heading = element.createEl('h3', {
					cls: 'post-bases-group-heading', text: group.groupKey.trim() || 'No value',
				});
				this.resizeObserver.observe(group.heading);
			}
			group.list = element.createEl('ul');
		}
		this.refreshAllGridMetrics();
		const metrics = this.groups[0]?.metrics;
		const previous = this.previousRows;
		this.previousRows = undefined;
		if (this.readingPosition && previous && metrics && sameGridMetrics(previous.metrics, metrics)) {
			for (const [index, post] of this.posts.entries()) {
				const height = previous.heights.get(postKey(post));
				if (height) this.measuredHeights.set(index, height);
			}
		}
		this.rebuildAllOffsets();
	}

	private renderVirtualWindow(forcedIndex = -1): void {
		if (!this.posts.length) return;
		if (this.containerEl.clientWidth === 0 || this.containerEl.clientHeight === 0) {
			this.hasRenderableSize = false;
			this.pendingRender = true;
			return;
		}
		this.hasRenderableSize = true;
		this.pendingRender = false;
		const rootRect = this.containerEl.getBoundingClientRect();
		const viewportHeight = this.containerEl.clientHeight;
		const topBound = rootRect.top - viewportHeight;
		const bottomBound = rootRect.bottom + viewportHeight * 2;
		let low = 0;
		let high = this.groups.length;
		while (low < high) {
			const middle = (low + high) >>> 1;
			const element = this.groups[middle]?.element;
			if (element && element.getBoundingClientRect().bottom < topBound) low = middle + 1;
			else high = middle;
		}
		const firstGroup = low;
		low = firstGroup;
		high = this.groups.length;
		while (low < high) {
			const middle = (low + high) >>> 1;
			const element = this.groups[middle]?.element;
			if (element && element.getBoundingClientRect().top <= bottomBound) low = middle + 1;
			else high = middle;
		}
		const lastGroup = low;

		const activeItem = this.containerEl.ownerDocument.activeElement?.closest<HTMLLIElement>('[data-post-index]');
		const activeIndex = activeItem && this.containerEl.contains(activeItem)
			? Number(activeItem.dataset.postIndex)
			: -1;
		const renderIndexes = new Set<number>();
		const groupsToRender = new Set<IndexedGroup>();
		const indexesByGroup = new Map<IndexedGroup, number[]>();
		for (let groupIndex = firstGroup; groupIndex < lastGroup; groupIndex++) {
			const group = this.groups[groupIndex];
			const list = group?.list;
			const metrics = group?.metrics;
			if (!group || !list || !metrics) continue;
			const count = group.endIndex - group.startIndex;
			const rowCount = Math.ceil(count / metrics.columns);
			if (!rowCount) continue;
			if (group.rowOffsets.length !== rowCount + 1) this.rebuildGroupOffsets(group);
			const viewportTop = rootRect.top - list.getBoundingClientRect().top;
			const startRow = Math.max(0, findRowAtOffset(group.rowOffsets, rowCount, viewportTop - viewportHeight));
			const endRow = Math.min(rowCount, findRowAtOffset(group.rowOffsets, rowCount, viewportTop + viewportHeight * 2) + 1);
			for (let row = startRow; row < endRow; row++) {
				for (let column = 0; column < metrics.columns; column++) {
					const index = group.startIndex + row * metrics.columns + column;
					if (index < group.startIndex + count) {
						renderIndexes.add(index);
						const indexes = indexesByGroup.get(group) ?? [];
						indexes.push(index);
						indexesByGroup.set(group, indexes);
					}
				}
			}
			if (startRow < endRow) groupsToRender.add(group);
		}
		const addForcedIndex = (index: number) => {
			if (index < 0 || index >= this.posts.length) return;
			const group = findGroupForIndex(this.groups, index);
			if (group) {
				groupsToRender.add(group);
				renderIndexes.add(index);
				const indexes = indexesByGroup.get(group) ?? [];
				if (!indexes.includes(index)) indexes.push(index);
				indexesByGroup.set(group, indexes);
			}
		};
		addForcedIndex(activeIndex);
		addForcedIndex(forcedIndex);
		for (const [index, item] of this.mountedPosts) {
			if (renderIndexes.has(index)) continue;
			this.bodyQueue.delete(index);
			this.closeImage(item);
			this.cardTasks.get(index)?.abort();
			this.cardTasks.delete(index);
			this.observeCard(item, false);
			item.remove();
			this.mountedPosts.delete(index);
		}
		const orderedGroups = [...groupsToRender].sort((left, right) => left.startIndex - right.startIndex);
		let addedCards = false;
		for (const group of orderedGroups) {
			const list = group.list;
			const metrics = group.metrics;
			if (!list || !metrics) continue;
			const indexes = (indexesByGroup.get(group) ?? []).sort((left, right) => left - right);
			let next: HTMLLIElement | null = null;
			for (let cursor = indexes.length - 1; cursor >= 0; cursor--) {
				const index = indexes[cursor];
				if (index === undefined) continue;
				let item = this.mountedPosts.get(index);
				if (!item) {
					addedCards = true;
					item = list.createEl('li');
					item.dataset.postIndex = String(index);
					item.setAttribute('aria-posinset', String(index - group.startIndex + 1));
					item.setAttribute('aria-setsize', String(group.endIndex - group.startIndex));
					this.mountedPosts.set(index, item);
					this.renderIndexedPost(index, item);
					this.observeCard(item, true);
				}
				const localIndex = index - group.startIndex;
				const row = Math.floor(localIndex / metrics.columns);
				const column = localIndex % metrics.columns;
				item.addClass('post-bases-virtual-position');
				item.style.setProperty('--post-bases-virtual-top', `${group.rowOffsets[row] ?? 0}px`);
				placeColumn(item, metrics, column);
				if (this.equalHeight) {
					const height = this.measuredHeights.get(index);
					const extra = height ? Math.max(0, (group.rowHeights[row] ?? height) - height) : 0;
					item.style.setProperty('--post-bases-footer-space', `${extra}px`);
				}
				if (item.nextSibling !== next) list.insertBefore(item, next);
				next = item;
			}
		}
		if (this.groups[0]?.list) {
			this.readingPosition = this.containerEl.scrollTop > 0 ? this.captureAnchor() : undefined;
		}
		this.returningBodies.clear();
		// Measure new rows after all cards have their final column widths.
		if (addedCards) {
			this.measurePreviews();
			for (const [index, item] of this.mountedPosts) {
				if (this.measuredHeights.has(index) || this.pendingHeights.has(index)) continue;
				const height = this.naturalHeight(item);
				if (height) this.pendingHeights.set(index, height);
			}
			if (this.equalHeight || this.pendingHeights.size) this.scheduleResize();
		}
	}

	private closeImage(root: HTMLElement): void {
		const modal = this.imageModal;
		if (!modal || !root.contains(modal.trigger)) return;
		this.imageModal = undefined;
		modal.close();
	}

	private clearCardTasks(): void {
		this.closeImage(this.containerEl);
		this.bodyQueue.clear();
		for (const task of this.cardTasks.values()) task.abort();
		this.cardTasks.clear();
	}

	private drainBodyQueue(): void {
		while (this.activeReads < 4 && this.bodyQueue.size) {
			const next = this.bodyQueue.entries().next().value;
			if (!next) return;
			const [index, read] = next;
			this.bodyQueue.delete(index);
			this.activeReads++;
			void read().finally(() => {
				this.activeReads--;
				this.drainBodyQueue();
			});
		}
	}

	private renderIndexedPost(index: number, item: HTMLLIElement) {
		const indexedPost = this.posts[index];
		if (!indexedPost || !this.cardSettings) return;
		const { entry, noteLabel } = indexedPost;
		const { mapping, avatarSize, layout, editing } = this.cardSettings;
		const post = toPost(entry, noteLabel, mapping, this.app, this.externalMode !== 'never');
		const key = postKey(indexedPost);
		const file = entry.file;
		const snapshot = post.useNoteBody && this.returningBodies.get(key);
		const preview = snapshot && snapshot.mtime === file.stat.mtime && snapshot.size === file.stat.size
			? snapshot : undefined;
		if (preview) this.bodySnapshots.set(item, preview);
		const inspectImages = post.useBodyImages && this.externalMode !== 'never';
		const needsAvatar = post.externalAvatar !== undefined;
		const automatic = this.externalMode === 'automatic';
		const task = post.useNoteBody || inspectImages || needsAvatar ? new AbortController() : undefined;
		if (task) this.cardTasks.set(index, task);
		const cache = editing.tags || editing.status || editing.favorite
			? this.app.metadataCache.getFileCache(file) : null;
		const tags = cache && editTarget(file, cache.frontmatter ?? {}, editing, 'tags');
		const status = cache && editTarget(file, cache.frontmatter ?? {}, editing, 'status');
		const favorite = cache && editTarget(file, cache.frontmatter ?? {}, editing, 'favorite');
		const { carousel, inspectBody } = renderPostCard(item, post, path => void this.openNote(path), {
			showStatus: mapping.status !== null,
			statusAppearance: this.cardSettings.statusAppearance,
			editFavorite: favorite && (favorite.initial ?? false) === (post.favorite ?? false) ? async value => {
				await saveProperty(this.app, favorite, value, this.currentEditing);
				favorite.initial = value;
			} : undefined,
			editTags: tags ? trigger => this.openTagEditor(tags, trigger) : undefined,
			editStatus: status ? {
				target: status,
				save: value => saveProperty(this.app, status, value, this.currentEditing),
			} : undefined,
			equalHeight: this.equalHeight,
			bodyLines: this.cardSettings.bodyLines,
			markdown: mapping.markdown,
			previousText: preview?.text,
			inspectImages,
			automatic,
			avatarRequest: task && needsAvatar ? { signal: task.signal, automatic } : undefined,
			openWikiLink: target => {
				const file = this.app.metadataCache.getFirstLinkpathDest(target, post.notePath);
				if (file?.extension === 'md') void this.openNote(file.path);
				else new Notice('Note not found.');
			},
			expanded: this.expandedBodies.has(key),
			setExpanded: expanded => {
				if (expanded) {
					// Let the text grow downwards even when the reader was at the end.
					this.atEnd = false;
					this.expandedBodies.add(key);
				} else {
					this.expandedBodies.delete(key);
				}
			},
			showDisplayName: mapping.showDisplayName,
			showAvatar: mapping.avatar !== null,
			avatarSize,
			media: {
				layout,
				previous: this.carousels.get(key),
				closeImage: root => this.closeImage(root),
				openImage: (trigger, images, indexInGallery, label) => {
					this.closeImage(this.containerEl);
					const modal = new PostImageModal(this.app, trigger, images, indexInGallery, label, () => {
						if (this.imageModal !== modal) return;
						this.imageModal = undefined;
						if (trigger.isConnected) trigger.focus({ preventScroll: true });
					});
					this.imageModal = modal;
					modal.open();
				},
			},
		});
		if (carousel) this.carousels.set(key, carousel);
		if (!task || (!post.useNoteBody && !inspectImages)) return;
		// Keep the scroll range intact until the note body replaces its placeholder.
		const height = this.measuredHeights.get(index);
		const placeholder = height ? item.querySelector<HTMLElement>('.post-bases-card') : null;
		if (placeholder) placeholder.style.minHeight = `${height}px`;
		this.bodyQueue.set(index, async () => {
			const stat = file.stat && { mtime: file.stat.mtime, size: file.stat.size };
			let text: string | undefined;
			try {
				text = await this.app.vault.cachedRead(file);
			} catch {
				// Keep local attachments and report the failure only on a live card.
				text = undefined;
			}
			if (task.signal.aborted || this.mountedPosts.get(index) !== item ||
				file.path !== post.notePath || this.app.vault.getFileByPath(post.notePath) !== file) return;
			this.bodySnapshots.delete(item);
			if (post.useNoteBody && stat && text !== undefined && text.length <= 131072) {
				this.bodySnapshots.set(item, { ...stat, text });
			}
			placeholder?.style.removeProperty('min-height');
			const state = inspectBody(text, task.signal);
			if (state) this.carousels.set(key, state);
			const fallback = item.querySelector<HTMLElement>('.post-bases-note:focus');
			if (fallback?.dataset.pendingSlide) {
				item.querySelector<HTMLElement>(`[data-slide-action="${fallback.dataset.pendingSlide}"]:not([tabindex="-1"])`)?.focus({ preventScroll: true });
			} else if (fallback && this.pendingBodyFocus.delete(fallback)) {
				item.querySelector<HTMLElement>('.post-bases-body-toggle:not([hidden])')?.focus({ preventScroll: true });
			}
		});
		this.drainBodyQueue();
	}

	private onKeyDown(event: KeyboardEvent): void {
		if (event.key !== 'Tab') return;
		const target = this.containerEl.ownerDocument.activeElement;
		if (!target || target !== event.target || !this.containerEl.contains(target)) return;
		const item = target.closest<HTMLLIElement>('[data-post-index]');
		if (!item) return;
		const control = target.closest<HTMLElement>(focusableSelector);
		if (!control) return;
		const focusable = Array.from(item.querySelectorAll<HTMLElement>(focusableSelector));
		if ((event.shiftKey && focusable[0] !== control) ||
			(!event.shiftKey && focusable[focusable.length - 1] !== control)) return;
		const index = Number(item.dataset.postIndex) + (event.shiftKey ? -1 : 1);
		// Mount the adjacent card before the browser chooses the next Tab target.
		if (index >= 0 && index < this.posts.length) this.renderVirtualWindow(index);
	}

	refreshPreset(id: string): void {
		if (this.cardSettings && this.config.get(STATUS_PRESET) === id) this.onDataUpdated();
	}

	setExternalMode(mode: ExternalMode): void {
		this.externalMode = mode;
		if (this.cardSettings) this.onDataUpdated();
	}

	private releaseEmbedHeight(): void {
		if (!this.heightReleaseFrame) return;
		this.resizeWindow.cancelAnimationFrame(this.heightReleaseFrame);
		this.heightReleaseFrame = 0;
		this.containerEl.style.removeProperty('min-height');
	}

	onDataUpdated(): void {
		const root = this.containerEl;
		// An auto-sized embed can collapse while its rows are replaced, clamping
		// the enclosing note's scroll position before the new cards are measured.
		const reserveHeight = Platform.isIosApp && this.posts.length > 0 &&
			root.clientHeight > 0 && root.scrollHeight === root.clientHeight;
		if (!reserveHeight) {
			this.redrawPosts();
			return;
		}
		root.style.minHeight = `${root.offsetHeight}px`;
		try {
			this.redrawPosts();
		} finally {
			// Run after the row measurement scheduled during rendering.
			this.resizeWindow.cancelAnimationFrame(this.heightReleaseFrame);
			this.heightReleaseFrame = this.resizeWindow.requestAnimationFrame(() => this.releaseEmbedHeight());
		}
	}

	private redrawPosts(): void {
		const anchor = this.readingPosition;
		const previous = this.posts;
		this.atEnd = false;
		const focused = this.containerEl.querySelector<HTMLElement>(':focus');
		const keepListFocus = Platform.isIosApp && focused?.matches(statusSelect);
		if (keepListFocus) this.retainStatusFocusOnList();
		const restoreEditor = ['.post-bases-manage-presets', '.post-bases-edit-tags', statusSelect, 'button.post-bases-favorite']
			.find(selector => focused?.matches(selector));
		const restoreBody = focused && (focused.matches('.post-bases-body-toggle') || this.pendingBodyFocus.has(focused));
		this.resizeWindow.cancelAnimationFrame(this.resizeFrame);
		this.resizeFrame = 0;
		this.pendingLayoutChange = false;
		this.pendingRender = false;
		this.hasRenderableSize = false;
		this.viewportResizePending = false;
		this.resizeAnchor = undefined;
		// A hidden tab may receive several updates before its first visible layout.
		const metrics = this.groups[0]?.metrics;
		if (!anchor) this.previousRows = undefined;
		if (metrics) {
			this.returningBodies.clear();
			const heights = new Map<string, number>();
			for (const [index, item] of this.mountedPosts) {
				const height = this.measuredHeights.get(index);
				const post = previous[index];
				if (anchor && post && height) heights.set(postKey(post), height);
				const snapshot = this.bodySnapshots.get(item);
				if (post && snapshot) this.returningBodies.set(postKey(post), snapshot);
			}
			if (anchor) this.previousRows = { metrics, heights };
		}
		this.resetVirtualGeometry();
		this.containerEl.empty();
		const mapping = getPropertyMapping(this.config);
		const bodyLines = getBodyLines(this.config);
		const previousMapping = this.cardSettings?.mapping;
		if (!bodyLines || (!mapping.body && !mapping.useNoteBody) ||
			mapping.body !== previousMapping?.body || mapping.useNoteBody !== previousMapping?.useNoteBody) {
			this.expandedBodies.clear();
		}
		const editing = getEditing(this.config, mapping, this.presetManager.presets);
		this.cardSettings = {
			mapping,
			editing,
			statusAppearance: getStatusAppearance(this.config, editing.options, this.presetManager.presets),
			bodyLines,
			avatarSize: getAvatarSize(this.config),
			layout: getImageLayout(this.config),
		};
		const layoutSettings = getLayout(this.config);
		this.equalHeight = layoutSettings.equalHeight;
		this.containerEl.dataset.imageSize = layoutSettings.imageSize;
		this.containerEl.dataset.imageFit = layoutSettings.imageFit;
		this.containerEl.dataset.columns = layoutSettings.columns;
		this.containerEl.toggleClass('is-compact', layoutSettings.compact);
		this.containerEl.toggleClass('is-borderless', !layoutSettings.border);
		this.containerEl.toggleClass('is-virtual', true);

		const { posts, groups } = buildPostIndex(this.data.groupedData);
		this.posts = posts;
		this.groups = groups;
		const currentKeys = new Map(this.posts.map((post, index) => [postKey(post), index]));
		this.readingPosition = undefined;
		const oldPost = anchor && previous[anchor.index];
		if (anchor && oldPost) {
			const index = currentKeys.get(postKey(oldPost));
			// A reordered query starts at the top. Insertions and removals can keep the same reader position.
			let last = -1;
			if (index !== undefined && previous.every(post => {
				const rank = currentKeys.get(postKey(post));
				if (rank === undefined) return true;
				if (rank <= last) return false;
				last = rank;
				return true;
			})) this.readingPosition = { index, top: anchor.top };
			// Editing a filter, group or sort key can remove the anchor or reorder the query.
			if (!this.readingPosition && (editing.tags || editing.status || editing.favorite) && posts.length) {
				this.readingPosition = { index: Math.min(anchor.index, posts.length - 1), top: anchor.top };
			}
		}
		for (const key of this.expandedBodies) {
			if (!currentKeys.has(key)) this.expandedBodies.delete(key);
		}
		for (const key of this.carousels.keys()) {
			if (!currentKeys.has(key)) this.carousels.delete(key);
		}
		if (!this.posts.length) {
			this.returningBodies.clear();
			this.containerEl.createEl('p', { text: 'No Markdown notes to display.' });
			if (restoreEditor && !keepListFocus) this.focusList();
			return;
		}

		if (!this.containerEl.clientWidth || !this.containerEl.clientHeight) return;
		this.createGroups();
		this.restoreReadingPosition();
		const focusedPath = focused?.getAttribute('data-note-path');
		const focusedGroup = focused?.closest<HTMLElement>('[data-group-key]');
		const focusedGroupKey = focusedGroup?.dataset.groupKey;
		const focusedGroupHasKey = focusedGroup?.dataset.groupHasKey;
		let focusedIndex = focusedPath
			? this.posts.findIndex(post => post.entry.file.path === focusedPath &&
				post.groupKey === focusedGroupKey && String(post.hasGroupKey) === focusedGroupHasKey)
			: -1;
		if (focusedPath && focusedIndex < 0) {
			const matches = this.posts.filter(post => post.entry.file.path === focusedPath);
			if (matches.length === 1 && matches[0]) focusedIndex = this.posts.indexOf(matches[0]);
		}
		this.renderVirtualWindow(focusedIndex);
		if (keepListFocus) return;
		if (restoreEditor && focusedIndex < 0) this.focusList();
		if (focusedIndex >= 0) {
			const item = this.mountedPosts.get(focusedIndex);
			const action = focused?.getAttribute('data-slide-action') ?? focused?.dataset.pendingSlide;
			let target: HTMLElement | null | undefined;
			if (restoreBody) {
				target = item?.querySelector<HTMLElement>('.post-bases-body-toggle:not([hidden])');
				// Keep a Tab stop while cachedRead is pending. A user focus change cancels restoration.
				if (!target && mapping.useNoteBody && bodyLines) {
					const fallback = item?.querySelector<HTMLElement>('.post-bases-note');
					if (fallback) {
						this.pendingBodyFocus.add(fallback);
						fallback.addEventListener('blur', () => this.pendingBodyFocus.delete(fallback), { once: true });
					}
				}
			} else if (action) {
				target = item?.querySelector<HTMLElement>(`[data-slide-action="${action}"]`);
				const fallback = !target && item?.querySelector<HTMLElement>('.post-bases-note');
				if (fallback) {
					fallback.dataset.pendingSlide = action;
					fallback.addEventListener('blur', () => { delete fallback.dataset.pendingSlide; }, { once: true });
				}
			} else if (restoreEditor) {
				target = item?.querySelector<HTMLElement>(restoreEditor);
			} else if (focused?.matches('.post-bases-source')) {
				target = item?.querySelector<HTMLElement>('.post-bases-source');
			}
			(target ?? item?.querySelector<HTMLElement>('.post-bases-note'))?.focus({ preventScroll: true });
		}
	}

	// Re-read permissions and choices at write time, even if the card was mounted earlier.
	private readonly currentEditing = () => getEditing(this.config, undefined, this.presetManager.presets);

	private openTagEditor(target: TagTarget, trigger: HTMLButtonElement): void {
		if (this.tagModal) return;
		const { file, path, kind } = target;
		const cache = this.app.metadataCache.getFileCache(file);
		const latest = cache && editTarget(file, cache.frontmatter ?? {}, this.currentEditing(), kind);
		if (file.path !== path || this.app.vault.getFileByPath(path) !== file || latest?.name !== target.name) {
			new Notice('This property is no longer available for editing.');
			return;
		}
		this.tagModal = new PostTagModal(this.app, latest, this.currentEditing, () => {
			this.tagModal = undefined;
			if (trigger.isConnected) {
				trigger.focus({ preventScroll: true });
				return;
			}
			// The original card can be recycled, filtered out or moved to another group.
			for (const [index, item] of this.mountedPosts) {
				if (this.posts[index]?.entry.file !== file) continue;
				const control = item.querySelector<HTMLElement>('.post-bases-edit-tags');
				if (control) {
					control.focus({ preventScroll: true });
					return;
				}
			}
			this.focusList();
		});
		this.tagModal.open();
	}

	private retainStatusFocusOnList(): void {
		// Keep focus inside the embed before removing the select. Focusing its
		// replacement can reopen the iOS picker, while dropping focus can move the note.
		const root = this.containerEl;
		const positions = new Map<HTMLElement, number>();
		for (let el = root.parentElement; el; el = el.parentElement) {
			if (el.scrollTop > 0) positions.set(el, el.scrollTop);
		}
		this.focusList();
		if (!positions.size) return;
		this.resizeWindow.requestAnimationFrame(() => {
			if (!root.isConnected || root.ownerDocument.activeElement !== root) return;
			for (const [el, top] of positions) {
				// Near the end of a note, relayout can clamp the scroll offset partway back.
				if (el.scrollTop < top && el.contains(root)) el.scrollTop = top;
			}
		});
	}

	private focusList(): void {
		this.containerEl.tabIndex = -1;
		this.containerEl.focus({ preventScroll: true });
	}

	private async openNote(path: string): Promise<void> {
		// The note may have moved or been deleted since the last query update.
		const file = this.app.vault.getFileByPath(path);
		if (!file) {
			new Notice('This note is no longer available.');
			return;
		}

		try {
			await this.app.workspace.getLeaf('tab').openFile(file);
		} catch {
			new Notice('Could not open the note.');
		}
	}
}
