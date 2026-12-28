import { Modal, Notice, setIcon, type App } from 'obsidian';
import { EditError, normalizeTag, saveProperty, tagKey, tagSuggestions, type TagTarget } from '../utils/propertyEditing';
import type { getEditing } from '../views/viewOptions';

const PAGE_SIZE = 30;
const recentTags = new WeakMap<App, Map<string, string[]>>();

function rememberTags(app: App, target: TagTarget, draft: string[]): void {
	const before = new Set(target.initial.map(tagKey));
	const added = draft.filter(tag => !before.has(tagKey(tag))).reverse();
	if (!added.length) return;
	const history = recentTags.get(app) ?? new Map<string, string[]>();
	const previous = history.get(target.name) ?? [];
	history.set(target.name, recentTagList(added, previous));
	recentTags.set(app, history);
}

export function recentTagList(added: string[], previous: string[]): string[] {
	const keys = new Set(added.map(tagKey));
	return [...added, ...previous.filter(tag => !keys.has(tagKey(tag)))].slice(0, 6);
}

// Keep the iterator between pages so Show more never rescans earlier matches.
export function* matchingTags(
	suggestions: ReadonlyMap<string, string>, selected: ReadonlyMap<string, string>, query: string,
): Generator<string, void> {
	for (const [key, tag] of suggestions) {
		if (!selected.has(key) && key.includes(query)) yield tag;
	}
}

function button(parent: HTMLElement, text: string, action: () => void): HTMLButtonElement {
	const control = parent.createEl('button', { text, attr: { type: 'button' } });
	control.addEventListener('click', action);
	return control;
}

export class PostTagModal extends Modal {
	private saving = false;
	private closed = false;

	constructor(
		app: App,
		private target: TagTarget,
		private settings: () => ReturnType<typeof getEditing>,
		private restoreFocus: () => void,
	) {
		super(app);
		this.shouldRestoreSelection = false;
	}

	onOpen(): void {
		const { contentEl, target } = this;
		this.modalEl.addClass('post-bases-editor');
		this.setTitle('Edit tags');
		contentEl.createEl('p', { text: `${target.path} · ${target.name}`, cls: 'post-bases-edit-target' });
		this.renderTags(target.initial);
	}

	private renderTags(initial: string[]): void {
		const { contentEl } = this;
		const history = recentTags.get(this.app)?.get(this.target.name) ?? [];
		const suggestions = new Map(tagSuggestions(this.app, this.target.name).map(tag => [tagKey(tag), tag]));
		for (const tag of history) {
			if (!suggestions.has(tagKey(tag))) suggestions.set(tagKey(tag), tag);
		}
		const original = new Set(initial.map(tagKey));
		const draft = new Map(initial.map(tag => [tagKey(tag), tag.replace(/^#/, '')]));
		for (const [key, tag] of draft) suggestions.set(key, tag);

		const heading = (text: string) => contentEl.createEl('h3', { text, cls: 'post-bases-edit-heading' });
		heading('Selected tags');
		const selected = contentEl.createDiv('post-bases-choices');
		const row = contentEl.createDiv('post-bases-edit-row');
		const input = row.createEl('input', {
			attr: { type: 'text', 'aria-label': 'Search or create a tag', placeholder: 'Search or create a tag...', autocapitalize: 'none' },
		});
		const hint = contentEl.createDiv({ attr: { role: 'status' } });
		const recentHeading = heading('Recently used');
		const recent = contentEl.createDiv('post-bases-choices');
		heading('Suggestions');
		const results = contentEl.createDiv('post-bases-suggestions');
		const actions = contentEl.createDiv('post-bases-edit-row post-bases-edit-actions');
		button(actions, 'Cancel', () => this.close());
		const save = button(actions, 'Save', () => void this.save([...draft.values()]));
		save.addClass('mod-cta');

		function append(text: string, fromList?: HTMLButtonElement) {
			const tag = normalizeTag(text);
			if (!tag) return;
			const key = tagKey(tag);
			if (draft.has(key)) return;
			draft.set(key, suggestions.get(key) ?? tag);
			const index = fromList && !input.value ? Array.from(results.children).indexOf(fromList) : -1;
			input.value = '';
			refresh();
			const next = index < 0 ? null : results.children.item(index) ?? results.lastElementChild;
			if (next?.matches('button')) (next as HTMLButtonElement).focus({ preventScroll: true });
			else input.focus({ preventScroll: true });
		}

		function choice(label: string, tag: string) {
			const item = button(results, label, () => append(tag, item));
			setIcon(item.createSpan({ attr: { 'aria-hidden': 'true' } }), 'plus');
			return item;
		}

		let previousQuery = '';
		let limit = PAGE_SIZE;
		function search() {
			const query = tagKey(input.value);
			const sameQuery = previousQuery === query;
			const scrollTop = sameQuery ? results.scrollTop : 0;
			if (!sameQuery) limit = PAGE_SIZE;
			previousQuery = query;
			recentHeading.hidden = recent.hidden = !!query || !recent.childElementCount;
			const tag = normalizeTag(input.value);
			const duplicate = tag && draft.has(tagKey(tag));
			hint.setText(!input.value.trim() ? '' : duplicate ? 'Tag already selected.' : !tag ? 'Enter a valid tag.' : '');
			save.disabled = !!input.value.trim() || (draft.size === original.size && [...original].every(key => draft.has(key)));
			results.empty();
			const create = tag && !duplicate && !suggestions.has(tagKey(tag));
			if (create) choice(`Create "${tag}"`, tag);
			const matches = matchingTags(suggestions, draft, query);
			let next = matches.next();
			function renderPage(size: number, focusFirst = false) {
				for (let i = 0; i < size && !next.done; i++) {
					const item = choice(`#${next.value}`, next.value);
					if (focusFirst && i === 0) item.focus();
					next = matches.next();
				}
				if (next.done) return;
				const more = button(results, 'Show more', () => {
					more.remove();
					limit += PAGE_SIZE;
					renderPage(PAGE_SIZE, true);
				});
			}
			renderPage(limit);
			if (!results.childElementCount) results.createDiv({ cls: 'post-bases-empty', text: 'No matching tags.' });
			results.scrollTop = scrollTop;
		}

		function refresh() {
			selected.empty();
			if (!draft.size) selected.createSpan({ cls: 'post-bases-empty', text: 'No tags selected.' });
			for (const [key, tag] of draft) {
				const remove = button(selected, `#${tag} ×`, () => {
					draft.delete(key);
					refresh();
					input.focus();
				});
				remove.setAttribute('aria-label', `Remove #${tag}`);
			}
			recent.empty();
			for (const tag of history) {
				const key = tagKey(tag);
				if (draft.has(key)) continue;
				const value = suggestions.get(key) ?? tag;
				button(recent, `#${value}`, () => append(value));
			}
			search();
		}
		input.addEventListener('input', search);
		let composing = false;
		input.addEventListener('compositionstart', () => { composing = true; });
		input.addEventListener('compositionend', () => { composing = false; });
		input.addEventListener('keydown', event => {
			if (event.key !== 'Enter' || composing || event.isComposing) return;
			event.preventDefault();
			append(input.value);
		});
		refresh();
		input.focus();
	}

	private async save(draft: string[]): Promise<void> {
		if (this.saving || this.closed) return;
		this.saving = true;
		this.contentEl.inert = true;
		try {
			await saveProperty(this.app, this.target, draft, this.settings);
			rememberTags(this.app, this.target, draft);
			if (!this.closed) this.close();
		} catch (error) {
			this.saving = false;
			this.contentEl.inert = false;
			new Notice(error instanceof EditError ? error.message : 'Could not save the note properties.');
		}
	}

	onClose(): void {
		this.closed = true;
		this.contentEl.empty();
		this.restoreFocus();
	}
}
