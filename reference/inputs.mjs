import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = fileURLToPath(new URL('../', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const canonical = bytes => bytes.toString('utf8').replaceAll('\r\n', '\n');
const pinned = '60cbdfc0a8e0af54daa00fdc27b647d431543bce2dd23bb871c0ea380f2589c5';
const manifest = canonical(readFileSync(new URL('./b0.json', import.meta.url)));
assert.equal(sha256(manifest), pinned, 'Unreviewed reference lock');
const lock = JSON.parse(manifest);

function inputNames() {
	const names = [
		'.dockerignore', '.github/workflows/reference.yml', 'Dockerfile', 'compose.yaml',
		'package.json', 'tsconfig.json', 'tsconfig.protocol.json', 'yarn.lock',
		'reference/check.mjs', 'reference/controls.mjs',
	];
	for (const tree of ['reference/coverage', 'reference/edges', 'src', 'tests', 'types', 'config', 'public', 'views']) {
		for (const file of readdirSync(join(root, tree), { recursive: true, withFileTypes: true })) {
			if (file.isDirectory()) continue;
			assert.ok(file.isFile(), 'Unexpected input type in ' + tree);
			const path = join(file.parentPath, file.name).slice(root.length).replaceAll('\\', '/');
			if (!path.endsWith('.md')) names.push(path);
		}
	}
	return names.sort();
}

export function verifyFiles(files) {
	for (const file of Object.keys(files)) assert.ok(Object.hasOwn(lock.files, file), 'Unexpected input ' + file);
	for (const [file, hash] of Object.entries(lock.files)) {
		assert.ok(Object.hasOwn(files, file), 'Missing input ' + file);
		assert.equal(files[file], hash, 'Changed input ' + file);
	}
}

function expectations(inputs) {
	const read = name => JSON.parse(inputs.get('tests/parity/baseline/' + name + '.json'));
	const scope = read('scope');
	assert.equal(scope.source, lock.product, 'Product revision');
	assert.equal(scope.component, 'BCL-Server');
	const legacy = read('legacy').flatMap(({ file, cases }) => cases.map(item => ({ ...item, file })));
	const titles = new Map(lock.titles.map(title => [title.split(' ')[0], title]));
	const additions = Object.entries(read('additional')).flatMap(([file, ids]) =>
		ids.map(id => ({ id, title: titles.get(id), file, scope: 'reference' })));
	assert.equal(legacy.length, 40, 'Legacy cases');
	assert.equal(additions.length, 42, 'Reference cases');
	assert.equal(titles.size, additions.length, 'Reference titles');
	const items = [...legacy, ...additions];
	assert.equal(new Set(items.map(item => item.id)).size, items.length, 'Repeated ID');
	assert.equal(new Set(items.map(item => key(item.file, item.title))).size, items.length, 'Repeated test');
	return items.map(item => {
		const bytes = inputs.get(item.file);
		assert.ok(bytes && item.id && item.title && item.scope, 'Invalid case ' + item.id);
		return { ...item, sha256: sha256(bytes), canonicalSha256: sha256(canonical(bytes)) };
	});
}

export function readInputs() {
	const inputs = new Map();
	const files = {};
	for (const name of inputNames()) {
		assert.ok(Object.hasOwn(lock.files, name), 'Unexpected input ' + name);
		const bytes = readFileSync(join(root, name));
		inputs.set(name, bytes);
		files[name] = sha256(canonical(bytes));
	}
	verifyFiles(files);
	return { files, product: lock.product, cases: expectations(inputs) };
}

export function key(file, title) {
	return JSON.stringify([file, title]);
}

export function profile(reference) {
	return {
		component: 'BCL-Server', product: reference.product, revision: process.env.GITHUB_SHA ?? null,
		node: process.version, os: process.platform, arch: process.arch, inputLockSha256: pinned,
	};
}

export function checkReport(report, reference) {
	for (const [field, expected] of Object.entries(profile(reference))) {
		assert.equal(report[field], expected, 'Unexpected report ' + field);
	}
	assert.equal(report.complete, true, 'Incomplete results');
	assert.deepStrictEqual(report.missing, [], 'Missing cases');
	assert.ok(Array.isArray(report.results), 'Missing report results');
	const remaining = new Map(reference.cases.map(item => [item.id, item]));
	for (const row of report.results) {
		const expected = remaining.get(row.id);
		assert.ok(expected, 'Unknown or duplicate result ' + row.id);
		assert.deepStrictEqual(row, { ...expected, passed: true }, 'Mismatched result ' + row.id);
		remaining.delete(row.id);
	}
	assert.equal(remaining.size, 0, 'Missing results ' + [...remaining.keys()].join(', '));
}
