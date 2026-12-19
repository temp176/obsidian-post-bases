import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { createImageBudget, loadExternalImage } = await loadModule('src/utils/externalImages.ts');
const limit = 10 * 1024 * 1024;

function response(bytes = 1, type = 'image/png') {
	return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': type } });
}

function card(fetch) {
	const budget = createImageBudget();
	const controller = new AbortController();
	const win = { fetch, setTimeout, clearTimeout };
	const url = new URL('https://example.test/image');
	const load = () => loadExternalImage(win, url, controller.signal, budget);
	return { load, budget, controller, win };
}

test('omit credentials and referrers, reject redirects and release object URLs', async t => {
	const revoke = t.mock.method(URL, 'revokeObjectURL');
	let request;
	const { load, controller } = card((url, options) => {
		request = options;
		return response();
	});
	const first = await load();
	assert.equal(request.credentials, 'omit');
	assert.equal(request.referrerPolicy, 'no-referrer');
	assert.equal(request.redirect, 'error');
	assert.equal(request.cache, 'no-store');
	first.release();
	const second = await load();
	controller.abort();
	assert.deepEqual(revoke.mock.calls.map(call => call.arguments[0]), [first.src, second.src]);
});

test('charge failed attempts and reject downloads beyond either byte limit', async () => {
	const sizes = [limit + 1, limit, limit];
	const { load, budget } = card(() => response(sizes.shift()));
	let exhausted = 0;
	budget.exhausted.add(() => exhausted++);
	assert.equal(budget.remaining, 3 * limit);
	assert.equal(await load(), undefined);
	assert.equal(budget.remaining, 2 * limit - 1);
	const image = await load();
	image.release();
	assert.equal(await load(), undefined);
	assert.equal(budget.remaining, 0);
	assert.equal(exhausted, 1);
	assert.equal(await load(), undefined);
	assert.equal(exhausted, 1);
});

test('share two slots and skip queued downloads when the card is removed', async () => {
	const pending = [];
	const { load, controller, budget } = card((url, { signal }) => new Promise((resolve, reject) => {
		pending.push(resolve);
		signal.addEventListener('abort', () => reject(signal.reason), { once: true });
	}));
	const requests = [load(), load(), load(), load()];
	assert.equal(pending.length, 2);
	pending[0](response(1, 'text/html'));
	assert.equal(await requests[0], undefined);
	assert.equal(pending.length, 3);
	controller.abort();
	assert.deepEqual(await Promise.all(requests), Array(4).fill(undefined));
	assert.equal(pending.length, 3);
	assert.equal(budget.active, 0);
});

test('abort a stalled request after 15 seconds and clear its timer', async () => {
	let timer, delay, cleared, signal;
	const { win, load } = card((url, options) => new Promise((resolve, reject) => {
		signal = options.signal;
		signal.addEventListener('abort', () => reject(signal.reason), { once: true });
	}));
	win.setTimeout = (callback, ms) => {
		timer = callback;
		delay = ms;
		return 42;
	};
	win.clearTimeout = id => { cleared = id; };
	const result = load();
	assert.equal(delay, 15000);
	timer();
	assert.equal(await result, undefined);
	assert.equal(signal.aborted, true);
	assert.equal(cleared, 42);
});
