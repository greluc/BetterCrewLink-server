import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { requests } from './cases.mjs';
import { verify } from './compare.mjs';
import { execute } from './execute.mjs';

test('both listeners deliver through every scheduled allocation renewal', () => {
	const inputs = readInputs();
	const forward = execute(structuredClone(requests));
	verify(forward);
	const reverse = execute(structuredClone(requests).reverse());
	verify(reverse.toReversed());
	assert.deepEqual(readInputs(), inputs);
	const file = process.env.BCL_RENEWAL_REPORT;
	if (file)
		writeFileSync(file, JSON.stringify({ ...profile(inputs), requests, forward, reverse }) + '\n', { flag: 'wx' });
});
