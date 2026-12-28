import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { getEditing, getViewOptions } = await loadModule('src/views/viewOptions.ts');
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
		['toggle', false], ['toggle', false], ['multitext', []],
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
	assert.deepEqual(getEditing(config(enabled)), { tags: 'tags', status: 'status', options: ['inbox', 'archived', 'A, B'] });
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
	renderStatus(control, editor);
	assert.equal(control.value, 'old');
	assert.deepEqual(values, ['old', 'inbox', 'archived', 'A, B', '']);
	for (const value of ['inbox', 'archived', '']) {
		control.value = value;
		control.change();
		await new Promise(resolve => setImmediate(resolve));
		assert.equal(control.value, value === 'archived' ? 'inbox' : value);
		assert.equal(control.caption, control.value || 'No Status');
	}
	assert.deepEqual(writes, ['inbox', undefined]);
});
