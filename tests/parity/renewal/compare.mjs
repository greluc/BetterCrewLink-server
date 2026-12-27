import assert from 'node:assert/strict';
import { answers } from './cases.mjs';
export function verify(rows) {
	assert.equal(rows.length, answers.length);
	for (const [index, expected] of answers.entries()) assert.deepEqual(rows[index], expected);
}
