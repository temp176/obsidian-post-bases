import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { getEditing, getViewOptions, getPropertyMapping, getStatusAppearance } = await loadModule('src/views/viewOptions.ts');
const cacheApi = 'export const getAllTags = cache => cache.tags;';
const { editTarget, mergeTags, normalizeTag, saveProperty, tagSuggestions } =
	await loadModule('src/utils/propertyEditing.ts', cacheApi);

const enabled = {
	postShowTags: true, postShowStatus: true, postEnableTagEditing: true, postEnableStatusEditing: true,
	postStatusOptions: [' inbox ', 'archived', 'inbox', '', null, 1, 'A, B'],
};

function config(values) {
	return {
		get: key => values[key],
		getAsPropertyId: key => /^(note|formula|file)\./.test(values[key]) ? values[key] : null,
	};
}

test('editing defaults off, independently of visibility and default assignments', () => {
	const group = getViewOptions(config({})).find(option => option.displayName === 'Editing');
	assert.deepEqual(group.items.map(item => [item.type, item.default]), [
		['toggle', false], ['toggle', false], ['toggle', false],
	]);
	for (const values of [{}, { postShowTags: true, postShowStatus: true },
		{ ...enabled, postShowTags: false, postShowStatus: false }, { ...enabled, postUseDefaults: false },
		{ ...enabled, postTags: 'file.tags', postStatus: 'formula.state' },
		{ ...enabled, postTags: 'invalid', postStatus: 'note.' },
		{ ...enabled, postTags: 'note.shared', postStatus: 'note.Shared' },
		{ ...enabled, postTags: 'note.__proto__', postStatus: 'note.tags' }]) {
		const editing = getEditing(config(values));
		assert.equal(editing.tags, undefined);
		assert.equal(editing.status, undefined);
	}
	assert.deepEqual(getEditing(config(enabled)), { tags: 'tags', status: 'status', favorite: undefined, options: ['inbox', 'archived', 'A, B'] });
	assert.equal(getEditing(config({ ...enabled, postShowTags: false })).status, 'status');
	assert.equal(getEditing(config({ ...enabled, postEnableStatusEditing: false })).tags, 'tags');
	assert.deepEqual(getEditing(config({ ...enabled, postStatusOptions: 'bad' })).options, []);
});

test('normalize tags without flattening hierarchy or accepting invalid input', () => {
	assert.equal(normalizeTag(' #日本語/ai-local_1 '), '日本語/ai-local_1');
	assert.equal(normalizeTag('🎨/絵'), '🎨/絵');
	for (const tag of [' ', '#', '##abc', 'a b', 'a#b', 'a.b', '42', 'x/', '/x', 'a//b', '[x]']) {
		assert.equal(normalizeTag(tag), undefined);
	}
});

test('tag deltas preserve order, spelling and concurrent additions and removals', () => {
	for (const value of [null, undefined, []]) {
		assert.deepEqual(mergeTags(value, [], ['#Tech', 'tech', 'TECH', '日本/語']), ['Tech', '日本/語']);
	}
	assert.deepEqual(mergeTags(['#Keep', 'added', 'remove', 'AI'], ['keep', 'gone', 'remove'],
		['keep', 'gone', 'ai', 'new']), ['#Keep', 'added', 'AI', 'new']);
	assert.deepEqual(mergeTags(['only'], ['only'], []), []);
	assert.throws(() => mergeTags(['bad tag'], [], ['new']));
	assert.throws(() => mergeTags([], [], ['bad tag']));
});

function fixture(properties = {}, overrides = {}) {
	const file = { path: 'card.md', extension: 'md' };
	const settings = () => getEditing(config({ ...enabled, ...overrides }));
	const note = { properties, body: '#inline [[Link]] ![[photo.png]]' };
	const app = {
		vault: { getFileByPath: path => path === file.path ? file : null, getMarkdownFiles: () => [file] },
		metadataCache: { getFileCache: () => ({ frontmatter: note.properties, tags: ['#inline', '#Tech', '#tech'] }) },
		fileManager: {
			processFrontMatter(current, update) {
				assert.equal(current, file);
				const next = structuredClone(note.properties);
				update(next);
				note.properties = next;
			},
		},
	};
	const target = kind => editTarget(file, note.properties, settings(), kind);
	return { app, file, settings, note, target };
}

test('only collect standard or mapped list suggestions from metadata, with case folding', () => {
	const { app } = fixture({ topics: ['X', 'x', 'bad tag', '日本/語'] });
	assert.deepEqual(tagSuggestions(app, 'tags').sort(), ['Tech', 'inline']);
	assert.deepEqual(tagSuggestions(app, 'topics').sort(), ['X', '日本/語']);
});

test('reject malformed or ambiguous properties on open and again on save', async () => {
	for (const value of [1, false, {}, ['a', 2], ['bad tag']]) {
		const { target } = fixture({ tags: value, status: value });
		assert.equal(target('tags'), undefined);
		assert.equal(target('status'), undefined);
	}
	assert.equal(fixture({ tags: 'single' }).target('tags'), undefined);
	assert.equal(fixture({ Status: 'old' }).target('status'), undefined);
	const { note, app, target, settings } = fixture();
	const edit = target('tags');
	note.properties.tags = [false];
	await assert.rejects(saveProperty(app, edit, ['new'], settings));
	assert.deepEqual(note.properties.tags, [false]);
});

test('write only the custom list and status, retaining unrelated metadata and body', async () => {
	const other = { tags: ['tech'], status: 'old', images: ['[[photo.png]]'], nested: { flag: false } };
	const { app, target, note, settings } = fixture({ ...other, topics: ['a', 'b'], state: 'unknown' },
		{ postTags: 'note.topics', postStatus: 'note.state' });
	const status = target('status');
	assert.equal(status.initial, 'unknown');
	await assert.rejects(saveProperty(app, status, 'unlisted', settings));
	assert.equal(note.properties.state, 'unknown');
	const tags = target('tags');
	note.properties.topics.push('external');
	await saveProperty(app, tags, ['b', '日本語'], settings);
	await saveProperty(app, status, 'inbox', settings);
	assert.deepEqual(note.properties, { ...other, topics: ['b', 'external', '日本語'], state: 'inbox' });
	await saveProperty(app, target('status'), undefined, settings);
	assert.deepEqual(note.properties, { ...other, topics: ['b', 'external', '日本語'] });
	assert.equal(note.body, '#inline [[Link]] ![[photo.png]]');
});

test('create missing fields only on save and reject stale status or changed mapping', async () => {
	const { app, target, note, settings } = fixture();
	const first = target('status');
	const second = target('status');
	assert.deepEqual(note.properties, {});
	await saveProperty(app, first, 'inbox', settings);
	await assert.rejects(saveProperty(app, second, 'archived', settings), /status changed/);
	await assert.rejects(saveProperty(app, target('status'), 'archived', () => ({ ...settings(), status: 'other' })));
	await saveProperty(app, target('tags'), ['a'], settings);
	assert.deepEqual(note.properties, { status: 'inbox', tags: ['a'] });
});

test('abort on move, deletion, replacement or a change during the write', async () => {
	for (const change of ['move', 'delete', 'replace', 'late']) {
		const { app, file, target, settings, note } = fixture();
		const status = target('status');
		if (change === 'move') file.path = 'moved.md';
		if (change === 'delete') app.vault.getFileByPath = () => null;
		if (change === 'replace') app.vault.getFileByPath = () => ({ ...file });
		if (change === 'late') app.fileManager.processFrontMatter = (_, update) => {
			file.path = 'moved.md';
			update(note.properties);
		};
		await assert.rejects(saveProperty(app, status, 'inbox', settings), /moved or deleted/);
		assert.deepEqual(note.properties, {});
	}
});

test('serialize edits per file and release the lock after failure', async () => {
	const { app, target, settings, note } = fixture();
	const original = app.fileManager.processFrontMatter;
	const pending = Promise.withResolvers();
	app.fileManager.processFrontMatter = () => pending.promise;
	const first = saveProperty(app, target('status'), 'inbox', settings);
	await assert.rejects(saveProperty(app, target('tags'), ['new'], settings), /Already saving/);
	pending.reject(new Error('write failed'));
	await assert.rejects(first, /write failed/);
	assert.deepEqual(note.properties, {});
	app.fileManager.processFrontMatter = original;
	await saveProperty(app, target('status'), 'archived', settings);
	assert.equal(note.properties.status, 'archived');
});

test('do not recreate a list removed elsewhere or serialize a duplicate addition', async () => {
	const { app, target, settings, note } = fixture({ tags: ['a'] });
	const tags = target('tags');
	delete note.properties.tags;
	const original = note.properties;
	await saveProperty(app, tags, [], settings);
	assert.equal(note.properties, original);
	assert.deepEqual(note.properties, {});
	note.properties.tags = ['B'];
	await saveProperty(app, tags, ['a', 'b'], settings);
	assert.equal(note.properties, original);
	assert.deepEqual(note.properties.tags, ['B']);
});

const { PostTagModal, matchingTags, recentTagList } = await loadModule('src/components/PostTagModal.ts', cacheApi + `
		export function setIcon() {}
		export class Notice {}
		export class Modal {
			constructor(app) { this.app = app; this.modalEl = this.contentEl = app.root; }
			setTitle() {}
			close() { this.onClose(); }
		}
	`);
test('tag search skips selected keys and preserves spelling across pages', () => {
	const tags = new Map([['a', 'A'], ['tech', 'Tech'], ['tech/ui', 'Tech/UI'], ['tech/日本語', 'Tech/日本語']]);
	const matches = matchingTags(tags, new Map([['tech', 'Tech']]), 'tech');
	assert.equal(matches.next().value, 'Tech/UI');
	assert.deepEqual([...matches], ['Tech/日本語']);
});

test('recent tags move to the front without case duplicates and stay bounded', () => {
	assert.deepEqual(recentTagList(['New', 'Tech'], ['a', 'tech', 'b', 'c', 'd', 'e']),
		['New', 'Tech', 'a', 'b', 'c', 'd']);
});

test('cancel discards tag changes', async () => {
	const { app, target, settings } = fixture({ tags: ['Tech'], status: 'other' }, { postStatusOptions: [] });
	let writes = 0;
	let restored = 0;
	app.fileManager.processFrontMatter = () => { writes++; };
	const buttons = new Map();
	app.root = {
		children: [],
		addClass() {}, empty() {}, createSpan() {}, createDiv() { return this; }, focus() {}, setText() {},
		querySelector() { return null; }, addEventListener() {}, setAttribute() {}, value: '', scrollTop: 0,
		createEl(tag, options) {
			if (tag !== 'button') return this;
			const element = Object.create(this);
			element.addEventListener = (_, callback) => buttons.set(options.text, callback);
			return element;
		},
	};
	const open = kind => {
		buttons.clear();
		new PostTagModal(app, target(kind), settings, () => { restored++; }).onOpen();
	};
	open('tags');
	buttons.get('#Tech ×')();
	buttons.get('#inline')();
	buttons.get('Cancel')();
	assert.equal(restored, 1);
	assert.equal(writes, 0);
});

test('inline status preserves unlisted values, supports clearing and rolls back on failure', async () => {
	const { renderStatus } = await loadModule('src/components/PostStatus.ts', cacheApi + 'export class Notice {} export function setIcon() {}');
	const { target } = fixture({ status: 'old' });
	const values = [];
	const control = {
		dataset: {},
		createEl(tag, options) {
			if (tag === 'option') values.push(options.attr.value);
			return this;
		},
		createSpan() { return this; }, setText(text) { this.caption = text; },
		setAttribute() {}, removeAttribute() {},
		addEventListener(_, callback) { this.change = callback; },
	};
	const writes = [];
	const editor = {
		target: target('status'),
		async save(value) {
			if (value === 'archived') throw new Error('conflict');
			writes.push(value);
		},
	};
	renderStatus(control, { ...editor, target: { ...editor.target, options: [] } });
	assert.equal(control.change, undefined);
	renderStatus(control, editor, { style: 'dot', colors: new Map([['inbox', 'blue']]) });
	assert.deepEqual(control.dataset, {});
	assert.equal(control.value, 'old');
	assert.deepEqual(values, ['old', 'inbox', 'archived', 'A, B', '']);
	for (const value of ['inbox', 'archived', '']) {
		control.value = value;
		control.change();
		// A second event during an in-flight save must not write twice.
		control.value = value;
		control.change();
		await new Promise(resolve => setImmediate(resolve));
		assert.equal(control.value, value === 'archived' ? 'inbox' : value);
		assert.equal(control.caption, control.value || 'No Status');
		assert.deepEqual(control.dataset, control.value ? { statusColor: 'blue', statusStyle: 'dot' } : {});
	}
	assert.deepEqual(writes, ['inbox', undefined]);
});

test('status colors follow names, not order or editing permissions', () => {
	const names = ['inbox', 'a.b', 'a_2e_b', '読書 中', 'inbox', 'Archive'];
	const values = { postStatusOptions: names, postShowStatus: true };
	const settings = config(values);
	const group = getViewOptions(settings).find(option => option.type === 'group' && option.displayName === 'Status');
	const [, style, , ...colors] = group.items;
	assert.equal(style.default, 'default');
	assert.equal(colors.length, 5);
	assert.equal(new Set(colors.map(item => item.key)).size, 5);
	assert.equal(Object.keys(colors[0].options).length, 10);
	for (const [index, color] of ['blue', 'red', 'pink', 'gray', '__proto__'].entries()) {
		values[colors[index].key] = color;
	}
	const read = () => getStatusAppearance(settings, getEditing(settings).options);
	assert.equal(getEditing(settings).status, undefined);
	assert.equal(read().colors.size, 0);
	values[style.key] = 'dot';
	assert.equal(read().style, 'dot');
	assert.equal(read().colors.get('読書 中'), 'gray');
	assert.equal(read().colors.has('Archive'), false);
	values.postStatusOptions = ['a_2e_b', 'inbox', 'new'];
	values[style.key] = 'pill';
	assert.equal(read().style, 'pill');
	assert.deepEqual([...read().colors], [['a_2e_b', 'pink'], ['inbox', 'blue']]);
	values[style.key] = 'bad';
	assert.equal(read().style, 'default');
});

const favoriteEnabled = { postShowFavorite: true, postEnableFavoriteEditing: true };

test('favorite visibility, default assignment and editing permission are independent', () => {
	const read = values => getEditing(config(values)).favorite;
	assert.equal(getPropertyMapping(config({})).favorite, null);
	assert.equal(getPropertyMapping(config({ postShowFavorite: true })).favorite, 'note.favorite');
	assert.equal(read({ postShowFavorite: true }), undefined);
	assert.equal(read({ postEnableFavoriteEditing: true }), undefined);
	assert.equal(read(favoriteEnabled), 'favorite');
	assert.equal(read({ ...favoriteEnabled, postUseDefaults: false }), undefined);
	for (const postFavorite of ['file.star', 'formula.like', 'bad', 'note.', 'note.tags', 'note.aliases']) {
		assert.equal(read({ ...favoriteEnabled, postFavorite }), undefined);
	}
	const conflict = getEditing(config({ ...enabled, ...favoriteEnabled, postFavorite: 'note.Status' }));
	assert.equal(conflict.favorite, undefined);
	assert.equal(conflict.status, undefined);
});

test('favorite writes only the mapped checkbox and keeps false on removal', async () => {
	for (const initial of [undefined, null, false, true]) {
		const other = { favorite: true, tags: ['coast'], status: 'inbox', images: ['a.png'] };
		const { app, target, note, settings } = fixture(initial === undefined ? other : { ...other, starred: initial },
			{ ...favoriteEnabled, postFavorite: 'note.starred' });
		const body = note.body;
		await saveProperty(app, target('favorite'), !initial, settings);
		assert.deepEqual(note.properties, { ...other, starred: !initial });
		assert.equal(note.body, body);
	}
});

test('favorite rejects wrong types, stale values, replaced files and revoked editing', async () => {
	for (const favorite of ['true', 'false', 0, 1, [], {}]) {
		assert.equal(fixture({ favorite }, favoriteEnabled).target('favorite'), undefined);
	}
	const { app, target, note, settings, file } = fixture({}, favoriteEnabled);
	const edit = target('favorite');
	await assert.rejects(saveProperty(app, edit, 'true', settings));
	await assert.rejects(saveProperty(app, edit, true, () => getEditing(config({}))));
	assert.deepEqual(note.properties, {});
	note.properties.favorite = false;
	await assert.rejects(saveProperty(app, edit, true, settings), /favorite state changed/);
	assert.equal(note.properties.favorite, false);
	const fresh = target('favorite');
	app.vault.getFileByPath = () => ({ ...file });
	await assert.rejects(saveProperty(app, fresh, true, settings), /moved or deleted/);
});

test('favorite ignores repeated clicks, keeps its display on failure and uses accessible labels', async () => {
	const { renderFavorite } = await loadModule('src/components/PostFavorite.ts', cacheApi +
		'export function setIcon() {} export class Notice {}');
	const attrs = new Map();
	const parent = {
		createEl() { return this; }, createSpan() { this.star = true; },
		setAttribute(key, value) { attrs.set(key, value); },
		hasAttribute(key) { return attrs.has(key); },
		removeAttribute(key) { attrs.delete(key); },
		addEventListener(_, click) { this.click = click; },
	};
	const post = { noteLabel: 'A', notePath: 'A.md' };
	renderFavorite(parent, post);
	assert.equal(parent.star, undefined);
	renderFavorite(parent, { ...post, favorite: true });
	assert.equal(parent.star, true);
	const calls = [];
	renderFavorite(parent, post, async value => {
		calls.push(value);
		if (calls.length === 1) throw new Error('failed');
	});
	parent.click();
	parent.click();
	await new Promise(resolve => setImmediate(resolve));
	assert.deepEqual(calls, [true]);
	assert.equal(attrs.get('aria-pressed'), 'false');
	assert.equal(parent.title, undefined);
	assert.equal(attrs.get('aria-label'), 'Add to favorites — A');
	parent.click();
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(attrs.get('aria-pressed'), 'true');
	assert.match(attrs.get('aria-label'), /Remove from favorites/);
	parent.click();
	await new Promise(resolve => setImmediate(resolve));
	assert.deepEqual(calls, [true, true, false]);
	assert.equal(attrs.get('aria-pressed'), 'false');
});

const { PresetStore, presetError, readPresets, sameStatuses } = await loadModule('src/utils/statusPresets.ts');
const clipping = {
	id: 'preset-1', name: 'Clippings',
	statuses: [{ value: 'inbox', color: 'blue' }, { value: '確認 中', color: 'green' }],
};

test('preset validation trims boundaries, preserves status case and tolerates damaged data', () => {
	const other = { ...clipping, id: 'other', name: 'Reading' };
	assert.equal(presetError(other, [clipping]), '');
	for (const patch of [{ name: ' ' }, { name: ' clippings ' }, { statuses: [] },
		{ statuses: [{ value: ' ', color: 'gray' }] }, { statuses: [{ value: 'ok', color: 'constructor' }] },
		{ statuses: [...clipping.statuses, { value: ' inbox ', color: 'red' }] }]) {
		assert.ok(presetError({ ...other, ...patch }, [clipping]));
	}
	assert.deepEqual(readPresets(null), []);
	assert.deepEqual(readPresets([null, {}, { ...other, id: 'none' }, clipping, clipping,
		{ ...other, statuses: [null, { value: ' Inbox ', color: 'invalid' }, ...clipping.statuses] }]),
	[clipping, { ...other, statuses: [{ value: 'Inbox', color: 'default' }, ...clipping.statuses] }]);
});

test('preset loading keeps the first usable definition and status in stored order', () => {
	const reading = { ...clipping, id: 'reading', name: 'Reading' };
	assert.deepEqual(readPresets([
		{ ...clipping, statuses: [null, { value: '  ' }] },
		{ ...clipping, statuses: [...clipping.statuses, { value: ' inbox ', color: 'red' }] },
		{ ...reading, name: ' CLIPPINGS ' },
		{ ...reading, id: clipping.id },
		reading,
	]), [clipping, reading]);
});

test('preset saves preserve plugin settings, IDs and order across reload and reject stale edits', async () => {
	let saved;
	const store = new PresetStore({ externalImages: 'never', unrelated: 7 }, async data => { saved = data; });
	await store.change(undefined, clipping);
	const first = store.presets[0];
	const updated = { ...clipping, name: 'Notes', statuses: [...clipping.statuses].reverse() };
	await store.change(first, updated);
	assert.equal(saved.externalImages, 'never');
	await store.update({ externalImages: 'ask' });
	assert.deepEqual(new PresetStore(saved).presets, [updated]);
	await assert.rejects(store.change(first));
	await store.change(store.presets[0]);
	assert.deepEqual(saved, { externalImages: 'ask', unrelated: 7, statusPresets: [] });
});

test('concurrent and failed saves leave the published presets intact', async () => {
	const store = new PresetStore({ statusPresets: [clipping] }, async () => { throw Error('disk'); });
	const pending = store.change(store.presets[0]);
	await assert.rejects(store.update({ externalImages: 'automatic' }), /progress/);
	await assert.rejects(pending, /disk/);
	assert.deepEqual(store.presets, [clipping]);
	await assert.rejects(store.change(store.presets[0]), /disk/);
});

test('shared presets preserve independent appearance, legacy custom settings and missing references', () => {
	const presets = [clipping];
	const values = { ...enabled, postStatusAppearance: 'pill', postStatusColor_inbox: 'pink' };
	const view = config(values);
	const editing = () => getEditing(view, undefined, presets);
	const appearance = () => getStatusAppearance(view, editing().options, presets);
	const items = () => getViewOptions(view, presets).find(o => o.type === 'group' && o.displayName === 'Status').items;
	assert.equal(appearance().colors.get('inbox'), 'pink');
	values.postStatusPreset = clipping.id;
	assert.equal(items()[2].shouldHide(), true);
	assert.deepEqual(items()[0].options, { none: 'None', 'preset-1': 'Clippings', custom: 'Custom (this view)' });
	assert.deepEqual(editing().options, ['inbox', '確認 中']);
	assert.equal(editing().status, 'status');
	assert.equal(appearance().colors.get('inbox'), 'blue');
	const second = config({ ...values, postEnableStatusEditing: false, postStatusAppearance: 'dot' });
	assert.equal(getEditing(second, undefined, presets).status, undefined);
	assert.equal(getStatusAppearance(second, [], presets).style, 'dot');
	assert.equal(appearance().style, 'pill');
	presets.pop();
	assert.match(items()[0].options[clipping.id], /Missing/);
	assert.equal(values.postStatusPreset, clipping.id);
	for (const id of [clipping.id, 'none', 123]) {
		values.postStatusPreset = id;
		assert.equal(editing().status, undefined);
		assert.deepEqual(editing().options, []);
		assert.equal(appearance().colors.size, 0);
	}
	values.postStatusPreset = 'custom';
	assert.equal(items()[2].shouldHide(), false);
	assert.equal(appearance().colors.get('inbox'), 'pink');
	assert.deepEqual(editing().options, ['inbox', 'archived', 'A, B']);
});

test('preset edits compare trimmed status values, colors and order', () => {
	const draft = structuredClone(clipping);
	const first = draft.statuses[0];
	first.value = ' inbox ';
	assert.ok(sameStatuses(clipping, draft));
	first.color = 'green';
	assert.equal(sameStatuses(clipping, draft), false);
	first.color = 'blue';
	draft.statuses.reverse();
	assert.equal(sameStatuses(clipping, draft), false);
	draft.statuses.reverse();
	assert.ok(sameStatuses(clipping, draft));
	draft.statuses.pop();
	assert.equal(sameStatuses(clipping, draft), false);
});
