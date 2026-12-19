import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { buildPostIndex, findGroupForIndex, postKey } = await loadModule('src/views/postIndex.ts');

function group(key, paths) {
	const entries = paths.map(path => {
		const slash = path.lastIndexOf('/');
		const dot = path.lastIndexOf('.');
		const parent = { path: slash < 0 ? '' : path.slice(0, slash) };
		return { file: { path, parent, basename: path.slice(slash + 1, dot), extension: path.slice(dot + 1) } };
	});
	return { key, hasKey: () => key !== undefined, entries };
}

test('skip non-Markdown groups and preserve order across group boundaries', () => {
	const { groups, posts } = buildPostIndex([
		group('B', ['One.md', 'img.png', 'Two.MD']),
		group('empty', ['a.jpg']),
		group('A', ['folder/One.md']),
	]);
	assert.deepEqual(posts.map(post => post.noteLabel), ['One (/)', 'Two', 'One (folder)']);
	assert.deepEqual(groups.map(g => g.groupKey), ['B', 'A']);
	assert.equal(findGroupForIndex(groups, -1), undefined);
	assert.equal(findGroupForIndex(groups, 0), groups[0]);
	assert.equal(findGroupForIndex(groups, 1), groups[0]);
	assert.equal(findGroupForIndex(groups, 2), groups[1]);
	assert.equal(findGroupForIndex(groups, 3), undefined);
});

test('distinguish absent and empty keys without disambiguating a repeated path', () => {
	const { posts } = buildPostIndex([group(undefined, ['A.md']), group('', ['A.md'])]);
	assert.deepEqual(posts.map(post => post.noteLabel), ['A', 'A']);
	assert.notEqual(postKey(posts[0]), postKey(posts[1]));
	assert.deepEqual(buildPostIndex([]), { groups: [], posts: [] });
});
