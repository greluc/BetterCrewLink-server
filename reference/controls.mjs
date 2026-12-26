import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readInputs, checkReport, profile, verifyFiles } from './inputs.mjs';

const reference = readInputs();
const sample = {
	...profile(reference),
	complete: true,
	missing: [],
	results: reference.cases.map(item => ({ ...item, passed: true })),
};

test('accept the full reviewed case set in any completion order', () => {
	checkReport({ ...sample, results: [...sample.results].reverse() }, reference);
	assert.equal(sample.results.length, 74);
});

test('reject changed, missing and additional reference inputs', () => {
	for (const file of ['src/index.ts', 'views/index.pug', 'public/home.css', 'tests/parity/lib/session.cjs',
		'tests/parity/baseline/legacy.json', 'tests/parity/baseline/additional.json', 'yarn.lock']) {
		const edited = { ...reference.files, [file]: 'modified' };
		assert.throws(() => verifyFiles(edited), /Changed input/);
		delete edited[file];
		assert.throws(() => verifyFiles(edited), /Missing input/);
	}
	assert.throws(() => verifyFiles({ ...reference.files, 'src/extra.ts': 'additional' }), /Unexpected input/);
});

test('reject altered evidence even when its complete flag remains true', () => {
	for (const change of [{ product: 'different' }, { revision: 'different' }, { arch: 'wrong' },
		{ inputLockSha256: 'wrong' }, { complete: false }, { missing: ['S05-HOST-01'] }]) {
		assert.throws(() => checkReport({ ...sample, ...change }, reference), assert.AssertionError);
	}
	const [first, ...others] = sample.results;
	for (const results of [[], others, [...others, others[0]], [...sample.results, first]]) {
		assert.throws(() => checkReport({ ...sample, results }, reference), assert.AssertionError);
	}
	for (const change of [{ title: 'renamed' }, { passed: false }, { id: 'foreign' }, { scope: 'different' },
		{ file: 'elsewhere' }, { sha256: 'incorrect' }, { canonicalSha256: 'incorrect' }]) {
		const results = [{ ...first, ...change }, ...others];
		assert.throws(() => checkReport({ ...sample, results }, reference), assert.AssertionError);
	}
});
