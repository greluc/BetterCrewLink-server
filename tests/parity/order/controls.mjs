import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assess } from './result.mjs';

const sent = [
	{ id: 1, bytes: 48, digest: 'first', channel: 16385 },
	{ id: 2, bytes: 4083, digest: 'second', channel: 16385 },
];

test('preserve the observed order and distinguish it from payload integrity', () => {
	const received = structuredClone(sent).reverse();
	assert.equal(assess(sent, sent), true);
	assert.equal(assess(sent, received), false);
	assert.deepEqual(received.map(frame => frame.id), [2, 1]);
});

test('reject loss, duplicates, replacement, truncation and delivery on another channel', () => {
	const [a, b] = sent;
	for (const result of [[a], [a, a], [a, b, b], [a, { ...b, id: 3 }], [a, { ...b, bytes: 48 }],
		[a, { ...b, digest: 'changed' }], [a, { ...b, channel: 16384 }]]) {
		assert.throws(() => assess(sent, result), assert.AssertionError);
	}
});
