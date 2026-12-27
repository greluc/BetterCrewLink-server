import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { checkRoom, compareRoute, paths } from './contracts.mjs';
import { fixture } from './fixture.mjs';
import { pages } from './pages.mjs';
import { handoff } from './handoff.mjs';

test('S02 and S05 compare directory responses and delayed departure on both listeners', async (t) => {
	const inputs = readInputs();
	const samples = [];
	for (const scheme of ['http', 'https']) {
		const group = { scheme, tests: [] };
		await t.test(scheme + ' pages', async (sub) => {
			group.pages = await pages(await fixture(sub, scheme));
		});
		assert.deepEqual(
			group.pages.map((row) => row.path),
			paths
		);
		for (const move of [false, true])
			for (const disconnect of [false, true]) {
				const options = { move, disconnect };
				await t.test([scheme, move ? 'switch' : 'stay', disconnect ? 'disconnect' : 'leave'].join(' '), async (sub) => {
					const answer = await handoff(await fixture(sub, scheme), options);
					checkRoom(options, answer);
					group.tests.push({ options, answer });
				});
			}
		assert.equal(group.tests.length, 4);
		samples.push(group);
	}
	const [plain, secure] = samples;
	plain.pages.forEach((row, i) => compareRoute(row, secure.pages[i]));
	assert.deepEqual(plain.tests, secure.tests);
	assert.deepEqual(readInputs(), inputs);
	const destination = process.env.BCL_TRANSPORT_REPORT;
	if (destination) writeFileSync(destination, JSON.stringify({ ...profile(inputs), samples }) + '\n', { flag: 'wx' });
});
