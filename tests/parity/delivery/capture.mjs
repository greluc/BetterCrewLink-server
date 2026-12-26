import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { measure } from './measure.cjs';
import { review, program } from './result.mjs';
import { verify } from './oracle.cjs';
const target = process.env.BCL_DELIVERY_REPORT;
assert.ok(target, 'Set BCL_DELIVERY_REPORT to a fresh output file');
test('capture controlled delivery and binding replacement', { timeout: 90000 }, async (t) => {
	const samples = [];
	for (const [index, mode] of program.entries()) {
		await t.test(mode + ' ' + (index + 1), async (sub) => {
			const run = await measure(sub, mode);
			const result = verify(run);
			sub.diagnostic(JSON.stringify(result));
			samples.push(run);
		});
	}
	const report = review(samples);
	writeFileSync(target, JSON.stringify(report) + '\n', { flag: 'wx' });
});
