import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import process from 'node:process';

const read = file => JSON.parse(readFileSync(new URL('./baseline/' + file + '.json', import.meta.url)));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');

/** Fail on incomplete server evidence even when the remaining tests succeed. */
export default async function* verify(source) {
	const pending = new Map();
	const ids = new Set();
	function add(file, title, id, scope) {
		const key = JSON.stringify([file, title]);
		assert.ok(id && !ids.has(id) && !pending.has(key), 'Repeated case ' + id);
		ids.add(id);
		pending.set(key, { id, file, scope, sha256: digest(file) });
	}
	for (const {file, cases} of read('legacy')) {
		for (const {id, title, scope} of cases) add(file, title, id, scope);
	}
	const additions = read('additional');
	for (const [file, names] of Object.entries(additions)) {
		for (const id of names) add(file, id, id, 'reference');
	}
	assert.ok(ids.size && ids.has('S02-TLS-01') && ids.has('S05-HOST-01'));
	const results = [];
	for await (const { type, data } of source) {
		if (!['test:pass', 'test:fail'].includes(type) || data.details.type === 'suite') continue;
		const file = relative(process.cwd(), data.file).replaceAll('\\', '/');
		const label = Object.hasOwn(additions, file) ? data.name.split(' ')[0] : data.name;
		const key = JSON.stringify([file, label]);
		const item = pending.get(key);
		assert.ok(item, 'Unknown or duplicate case ' + key);
		pending.delete(key);
		const passed = type === 'test:pass' && !data.skip && !data.todo;
		results.push({ ...item, title: data.name, passed });
	}
	const missing = Array.from(pending.values(), row => row.id);
	const complete = !missing.length && results.every(row => row.passed);
	const scope = read('scope');
	yield JSON.stringify({
		component: scope.component, product: scope.source, revision: process.env.GITHUB_SHA,
		node: process.version, os: process.platform, arch: process.arch, complete, missing, results,
	}, null, 2) + '\n';
	assert.ok(complete, 'Incomplete server test results: ' + missing.join(', '));
}
