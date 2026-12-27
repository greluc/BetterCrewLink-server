import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { requests } from './cases.mjs';
import { verify } from './compare.mjs';
import { observe } from './fixture.mjs';

const require = createRequire(import.meta.url);
const api = {
	manageAllocations: require('../../../dist/turnAllocations.js').manageAllocations,
	createLocalRoutes: require('../../../dist/localRelay.js').createLocalRoutes,
	Address: require('node-turn/lib/address'),
	Allocation: require('node-turn/lib/allocation'),
	Refresh: require('node-turn/lib/methods/refresh'),
	ChannelBind: require('node-turn/lib/methods/channelBind'),
};

test('both listeners deliver through every scheduled allocation renewal', () => {
	const inputs = readInputs();
	const execute = (queries) =>
		queries.map(({ id, operation, input }) => {
			assert.equal(operation, 'listener.renew');
			return { id, output: observe(input, api) };
		});
	const forward = execute(structuredClone(requests));
	verify(forward);
	const reverse = execute(structuredClone(requests).reverse());
	verify(reverse.toReversed());
	assert.deepEqual(readInputs(), inputs);
	const file = process.env.BCL_RENEWAL_REPORT;
	if (file)
		writeFileSync(file, JSON.stringify({ ...profile(inputs), requests, forward, reverse }) + '\n', { flag: 'wx' });
});
