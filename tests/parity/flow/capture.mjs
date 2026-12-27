import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { compare, queries } from './contract.mjs';
import { execute } from './execute.mjs';

test('server operations match the frozen responses independently of order', async t => {
	const inputs = readInputs();
	const samples = [];
	for (const reverse of [false, true]) {
		const requests = structuredClone(reverse ? queries.toReversed() : queries);
		const replies = [];
		for (const { id, operation, input } of requests) {
			await t.test(id, async sub => {
				const output = await execute(sub, operation, input);
				replies.push({ id, output });
			});
		}
		assert.deepStrictEqual(requests, reverse ? queries.toReversed() : queries);
		compare(replies, reverse);
		samples.push(replies);
	}
	assert.deepEqual(readInputs(), inputs);
	const file = process.env.BCL_FLOW_REPORT;
	if (file) writeFileSync(file, JSON.stringify({ ...profile(inputs), queries, samples }) + '\n', { flag: 'wx' });
});
