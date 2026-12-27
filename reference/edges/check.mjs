import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { profile, readInputs } from '../inputs.mjs';
import { compiled } from '../coverage/capture.mjs';
import { verifyMeasurements } from './evidence.mjs';
import { collect, groups, catalogue } from './catalogue.mjs';
import { compare } from './verify.mjs';

const [path, answers, ...extra] = process.argv.slice(2);
assert.ok(path && answers !== '' && !extra.length);
const report = JSON.parse(readFileSync(path));
const inputs = readInputs();
const { modules, batches, measurements, individual, requests, ...metadata } = report;
assert.deepEqual(metadata, profile(inputs));
assert.deepEqual(modules, compiled());
const data = await collect(batches, inputs.cases);
assert.deepEqual(requests, data.requests);
assert.deepEqual(Object.keys(measurements), groups);
assert.deepEqual(Object.keys(individual), groups);
for (const name of groups)
	verifyMeasurements(name, (await catalogue(name)).cases, batches[name], measurements[name], individual[name], modules);
if (answers) {
	const lines = readFileSync(answers, 'utf8').trimEnd().split(/\r?\n/);
	compare(
		data.responses,
		lines.map((line) => JSON.parse(line))
	);
	console.log('Verified candidate responses', lines.length);
}
console.log('Verified edge requests', requests.length);
