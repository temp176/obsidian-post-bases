import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { externalImages } = await loadModule('src/utils/externalImages.ts');
const example = '![](https://example.test/code)';
const image = '![ok](https://example.test/ok)';

function check(text) {
	assert.deepEqual(externalImages(text).map(({ markup, offset }) => [markup, offset]),
		[[image, text.indexOf(image)]], JSON.stringify(text));
}

test('skip fenced code in quotes and lists with different closing lengths', () => {
	const containers = [
		['', ''], ['> ', '> '], ['> > ', '>> '], ['- ', '  '], ['* ', '  '],
		['1. ', '   '], ['2) ', '   '], ['> - ', '>   '], ['- > ', '  > '],
	];
	for (const marker of ['~~~', '```', '~~~~']) {
		for (const [open, inner] of containers) {
			for (const eol of ['\n', '\r\n']) {
				check([open + marker + 'md', inner + example, inner + marker + marker[0], image].join(eol));
			}
		}
	}
});

test('preserve ordinary images and exclude comments and code', () => {
	for (const prefix of ['> ', '- ', '1. ', '> - ', '  ', '']) check(prefix + image);
	for (const block of [
		'> ~~~\n> ' + example, '- ~~~\n  ' + example, '`' + example + '`',
		'<!-- ' + example + ' -->', '%%' + example + '%%', '    ' + example,
		'~~~\n> ~~~\n' + example + '\n~~~',
	]) check(block + '\n' + image);
});

test('distinguish nested indented code from ordinary list and quote content', () => {
	for (const prefix of ['>', '-', '+', '*', '1.', '12)', ' > >', '> -', '- >', '1. > -', '  >  4.']) {
		for (const eol of ['\n', '\r\n']) {
			for (const gap of ['     ', '       ', '\t\t', '    \t']) {
				check(prefix + gap + example + eol + eol + image);
				check(prefix + gap + '~~~' + eol + image);
			}
			for (const gap of [' ', '  ', '    ']) check(prefix + gap + image);
		}
	}
});

test('reject insecure and credentialed URLs and keep duplicate image positions', () => {
	const prefix = '![](http://example.test/a) ![](https://user:pass@example.test/a) ';
	const matches = externalImages(prefix + image + image);
	assert.deepEqual(matches.map(item => item.offset), [prefix.length, prefix.length + image.length]);
	assert.deepEqual(matches.map(item => item.url.href), Array(2).fill('https://example.test/ok'));
});
