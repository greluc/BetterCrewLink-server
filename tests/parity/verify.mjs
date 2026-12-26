import assert from 'node:assert/strict';
import { relative } from 'node:path';
import process from 'node:process';
import { key, profile, readInputs } from '../../reference/inputs.mjs';

/** Match complete case names and their source identities against the reviewed fixture set. */
export default async function* verify(source) {
	const reference = readInputs();
	const pending = new Map(reference.cases.map(item => [key(item.file, item.title), item]));
	const results = [];
	for await (const { type, data } of source) {
		if (!['test:pass', 'test:fail'].includes(type) || data.details.type === 'suite') continue;
		const file = relative(process.cwd(), data.file).replaceAll('\\', '/');
		const label = key(file, data.name);
		const item = pending.get(label);
		assert.ok(item, 'Unknown or duplicate case ' + label);
		pending.delete(label);
		const passed = type === 'test:pass' && !data.skip && !data.todo;
		results.push({ ...item, passed });
	}
	const missing = Array.from(pending.values(), row => row.id);
	const complete = !missing.length && results.every(row => row.passed);
	yield JSON.stringify({ ...profile(reference), complete, missing, results }, null, 2) + '\n';
	assert.ok(complete, 'Incomplete server test results: ' + missing.join(', '));
}
