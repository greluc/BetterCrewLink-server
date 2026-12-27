import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { profile, readInputs } from '../inputs.mjs';
import { compiled } from '../coverage/capture.mjs';
import { ranges } from '../coverage/verify.mjs';
import { collect, groups } from './catalogue.mjs';
import { compare } from './verify.mjs';

const [path, answers, ...extra] = process.argv.slice(2);
assert.ok(path && answers !== '' && !extra.length);
const report = JSON.parse(readFileSync(path));
const inputs = readInputs();
const { modules, batches, measurements, requests, ...metadata } = report;
assert.deepEqual(metadata, profile(inputs));
assert.deepEqual(modules, compiled());
const data = await collect(batches, inputs.cases);
assert.deepEqual(requests, data.requests);
assert.deepEqual(Object.keys(measurements), groups);
for (const name of groups) {
	const runs = measurements[name];
	assert.deepEqual(Object.keys(runs), ['original', 'changed', 'repeat']);
	for (const samples of Object.values(runs)) {
		assert.ok(samples.length);
		assert.deepEqual(samples.map((s) => s.path).sort(), runs.original.map((s) => s.path).sort());
		for (const { path, isolated, blocks } of samples) {
			assert.equal(isolated, false);
			assert.ok(Object.hasOwn(modules, path));
			const functions = blocks.map(([functionName, isBlockCoverage, spans]) => ({
				functionName,
				isBlockCoverage,
				ranges: spans.map(([startOffset, endOffset, count]) => ({ startOffset, endOffset, count })),
			}));
			assert.deepEqual(ranges(functions, modules[path].length), blocks);
		}
	}
}
if (answers) {
	const lines = readFileSync(answers, 'utf8').trimEnd().split(/\r?\n/);
	compare(
		data.responses,
		lines.map((line) => JSON.parse(line))
	);
	console.log('Verified candidate responses', lines.length);
}
console.log('Verified edge requests', requests.length);
