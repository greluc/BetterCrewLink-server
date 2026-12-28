import assert from 'node:assert/strict';
import { answers } from './cases.mjs';
export function check(observations, direction) {
	assert.ok(['forward', 'reverse'].includes(direction));
	const expected = direction === 'forward' ? answers : answers.toReversed();
	assert.equal(observations.length, expected.length);
	for (const [i, row] of observations.entries()) assert.deepEqual(row, expected[i], expected[i].id);
}
