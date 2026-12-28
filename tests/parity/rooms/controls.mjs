import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answers } from './cases.mjs';
import { check } from './compare.mjs';

test('require both room targets, both connection lifetimes and all five host actions', () => {
	assert.equal(answers.length, 80);
	assert.equal(answers.filter((r) => r.output.claim.length).length, 16);
	assert.equal(answers.filter((r) => r.output.late.length).length, 40);
	check(answers, 'forward');
	check(answers.toReversed(), 'reverse');
	assert.throws(() => check(answers, 'reverse'), assert.AssertionError);
});

test('reject changed or missing routing observations', () => {
	for (const [i, row] of answers.entries()) {
		const copy = answers.slice();
		const output = { ...row.output };
		copy[i] = { ...row, output };
		for (const field of ['late', 'current', 'activity', 'claim', 'sizes', 'hosts', 'rejoined', 'remaining']) {
			output[field] = row.output[field].length ? [] : [['unexpected']];
			assert.throws(() => check(copy, 'forward'), assert.AssertionError);
			output[field] = row.output[field];
		}
	}
});
