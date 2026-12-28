import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { profile, readInputs } from '../inputs.mjs';
import { capture, compiled } from '../coverage/capture.mjs';
import { collect, groups, catalogue } from './catalogue.mjs';

import { verifyMeasurements } from './evidence.mjs';

assert.ok(!existsSync('config/peerConfig.yml'), 'Use an isolated test checkout without local settings');
const [destination] = process.argv.slice(2);
const inputs = readInputs();
const modules = compiled();
const child = 'reference/edges/child.mjs';
const individual = {};
const batches = {},
	measurements = {};
for (const name of groups) {
	const batch = (batches[name] = {});
	const phases = (measurements[name] = {});
	for (const phase of ['original', 'changed', 'repeat']) {
		const { output, captures } = capture([child, name, phase], modules);
		batch[phase] = output;
		phases[phase] = captures;
	}
	individual[name] = ['original', 'changed'].flatMap((phase) =>
		batch[phase].map((row, i) => {
			const { output, captures } = capture([child, name, phase, String(i)], modules);
			assert.deepEqual(output, [row], row.id);
			return { ...row, captures };
		})
	);
	verifyMeasurements(name, (await catalogue(name)).cases, batch, phases, individual[name], modules);
	console.log(name, batch.original.length);
}
const { requests } = await collect(batches, inputs.cases);
assert.deepEqual(compiled(), modules);
assert.deepEqual(readInputs(), inputs);
const report = { ...profile(inputs), modules, batches, measurements, individual, requests };
writeFileSync(destination, JSON.stringify(report) + '\n', { flag: 'wx' });
console.log('Verified paired inputs', requests.length);
