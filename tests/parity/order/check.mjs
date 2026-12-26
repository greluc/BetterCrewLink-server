import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { review, rounds, sizes } from './result.mjs';

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const inverted = review(report.samples);
const ordered = inverted.every(indices => indices.length === 0);
assert.deepEqual(report, { ...profile(readInputs()), sizes, rounds, samples: report.samples, inverted, ordered });
if (!ordered) {
	console.error('Relay arrival order differs for pair indices', inverted);
	if (process.argv[3] === '--observe') {
		console.log('::warning::Relay arrival order differs from send order. See order.json.');
	} else {
		process.exitCode = 1;
	}
}
