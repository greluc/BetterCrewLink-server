import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { profile, readInputs } from '../inputs.mjs';
import { capture, compiled } from '../coverage/capture.mjs';
import { collect, groups } from './catalogue.mjs';

assert.ok(!existsSync('config/peerConfig.yml'), 'Use an isolated test checkout without local settings');
const [destination] = process.argv.slice(2);
const inputs = readInputs();
const modules = compiled();
const batches = {},
	measurements = {};
for (const name of groups) {
	const batch = (batches[name] = {});
	const phases = (measurements[name] = {});
	for (const phase of ['original', 'changed', 'repeat']) {
		const { output, captures } = capture(['reference/edges/child.mjs', name, phase], modules);
		assert.ok(captures.length && captures.every((r) => !r.isolated));
		batch[phase] = output;
		phases[phase] = captures;
	}
	console.log(name, batch.original.length);
}
const { requests } = await collect(batches, inputs.cases);
assert.deepEqual(compiled(), modules);
assert.deepEqual(readInputs(), inputs);
const report = { ...profile(inputs), modules, batches, measurements, requests };
writeFileSync(destination, JSON.stringify(report) + '\n', { flag: 'wx' });
console.log('Verified paired inputs', requests.length);
