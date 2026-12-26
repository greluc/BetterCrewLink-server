const { test } = require('node:test');
const assert = require('node:assert/strict');
const { observeWorkers } = require('./lib/workers.cjs');
const input = require('./workers.json');

test('S07-SAMPLE-01 preserve worker order and independent counters across successive interval samples', async () => {
	const actual = await observeWorkers(input);
	assert.deepStrictEqual(actual, {
		utilization: [0.125, 0.875],
		intervals: [[0.75, 0], [0, 1]],
	});
});
