import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule.mjs';

const { calculateRowHeights, calculateRowOffsets, findRowAtOffset, getColumnStart, sameGridMetrics } =
	await loadModule('src/views/gridLayout.ts');

const { getLayout, getViewOptions } = await loadModule('src/views/viewOptions.ts');

test('default to three columns in both the menu and layout and respect saved choices', () => {
	const config = value => ({ get: key => key === 'postColumns' ? value : undefined });
	const options = getViewOptions(config(undefined)).flatMap(option => option.items ?? []);
	assert.equal(options.find(option => option.key === 'postColumns')?.default, 'three');
	for (const value of [undefined, null, 'invalid']) {
		assert.equal(getLayout(config(value)).columns, 'three');
	}
	for (const value of ['one', 'two', 'three', 'four', 'auto']) {
		assert.equal(getLayout(config(value)).columns, value);
	}
});

test('use group-relative rows, estimated heights and a partial last row', () => {
	const heights = new Map([[0, 500], [3, 100], [4, 150], [5, 120], [7, 310]]);
	assert.deepEqual(calculateRowHeights(5, 2, heights, 3), [150, 220, 310]);
	assert.deepEqual(calculateRowHeights(5, 4, heights, 3), [220, 310]);
	assert.deepEqual(calculateRowHeights(0, 1, heights), []);
});

test('include gaps between rows and locate exact boundaries in a long list', () => {
	const offsets = calculateRowOffsets(Array(1000).fill(90), 10);
	assert.equal(offsets.at(-1), 99990);
	for (let row = 0; row < 1000; row++) {
		assert.equal(findRowAtOffset(offsets, 1000, row * 100), row);
		assert.equal(findRowAtOffset(offsets, 1000, offsets[row + 1] - 1), row);
	}
	assert.equal(findRowAtOffset(offsets, 1000, offsets.at(-1)), 1000);
});

test('preserve fractional column positions and detect significant width changes', () => {
	const metrics = { columns: 3, columnWidths: [100.5, 101, 100], columnGap: 8, rowGap: 10 };
	assert.equal(getColumnStart(metrics, 0), 0);
	assert.equal(getColumnStart(metrics, 2), 217.5);
	assert.ok(sameGridMetrics(metrics, { ...metrics, columnWidths: [100.25, 101, 100] }));
	assert.ok(!sameGridMetrics(metrics, { ...metrics, columnWidths: [100, 101, 100] }));
});
