import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { review } from './result.mjs';
const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.deepEqual(report, review(report.samples));
if (!report.ordered) {
	if (process.argv[3] === '--observe')
		console.log('::warning::Delayed worker delivery changed message order. See delivery.json.');
	else {
		console.error('Delivery order differs from send order');
		process.exitCode = 1;
	}
}
