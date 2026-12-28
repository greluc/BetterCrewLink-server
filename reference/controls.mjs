import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
	assert.equal(sample.results.length, 82);
});

test('reject changed, missing and additional reference inputs', () => {
	for (const file of ['reference/coverage/capture.mjs', 'reference/edges/catalogue.mjs',
		'reference/edges/signal/index.mjs', 'reference/edges/lobby/vectors.mjs', 'reference/edges/config/config.mjs',
		'reference/edges/channel/timeline.mjs', 'reference/edges/verify.mjs', 'src/index.ts', 'views/index.pug', 'public/home.css', 'tests/parity/lib/session.cjs',
		'tests/parity/lib/server.cjs', 'tests/parity/lib/loopback.cjs', 'tests/parity/lib/coverage.cjs',
		'tests/parity/drain.test.cjs', 'tests/parity/lib/drain.cjs',
		'tests/parity/delivery/capture.mjs', 'tests/parity/delivery/check.mjs',
		'tests/parity/delivery/controls.mjs', 'tests/parity/delivery/fixture.cjs',
		'tests/parity/delivery/frames.cjs', 'tests/parity/delivery/measure.cjs',
		'tests/parity/delivery/observe.cjs', 'tests/parity/delivery/oracle.cjs',
		'tests/parity/delivery/recipe.json', 'tests/parity/delivery/result.mjs',
		'tests/parity/transport/capture.mjs',
		'tests/parity/transport/contracts.mjs',
		'tests/parity/transport/controls.mjs',
		'tests/parity/transport/fixture.mjs',
		'tests/parity/transport/handoff.mjs',
		'tests/parity/transport/pages.mjs',
		'tests/parity/transport/peers.mjs',
		'tests/parity/renewal/capture.mjs',
		'tests/parity/rooms/capture.mjs',
		'tests/parity/rooms/cases.mjs',
		'tests/parity/rooms/compare.mjs',
		'tests/parity/rooms/controls.mjs',
		'tests/parity/rooms/execute.mjs',
		'tests/parity/rooms/fixture.mjs',
		'tests/parity/image/capture.mjs',
		'tests/parity/image/controls.mjs',
		'tests/parity/image/probe.mjs',
		'tests/parity/image/verify.mjs',
		'tests/parity/renewal/cases.mjs',
		'tests/parity/renewal/compare.mjs',
		'tests/parity/renewal/controls.mjs',
		'tests/parity/renewal/fixture.mjs',
		'tests/parity/order/capture.mjs', 'tests/parity/order/check.mjs',
		'tests/parity/order/controls.mjs', 'tests/parity/order/result.mjs',
		'tests/parity/config.test.cjs', 'tests/parity/close.test.cjs', 'tests/parity/adapters.test.cjs', 'tests/parity/source-map.json',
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

test('reject missing configuration, close, diagnostic and reserve observations in a complete report', () => {
	for (const id of ['S03-LEVEL-01', 'S03-ADDRESS-01', 'S07-CLOSE-01', 'S08-RESERVE-01', 'S09-SEND-01', 'S10-SEND-01', 'S07-SAMPLE-01', 'S10-DRAIN-01']) {
		const results = sample.results.filter(row => row.id !== id);
		assert.throws(() => checkReport({ ...sample, results }, reference), new RegExp('Missing results ' + id));
	}
});

function verifyAssignments(map) {
	const active = reference.cases.filter(row => row.scope !== 'excluded-mobile').map(row => row.id);
	const assigned = new Set();
	for (const groups of Object.values(map.files)) {
		for (const { classification, cases, positions } of groups) {
			if (!['behaviour', 'internal-support'].includes(classification)) {
				assert.deepEqual(cases, [], 'Cases on an excluded group');
				continue;
			}
			assert.equal(new Set(cases).size, cases.length, 'Duplicate case within a source group');
			if (positions.length) for (const id of cases) assigned.add(id);
		}
	}
	assert.equal(map.source, reference.product);
	assert.equal(active.length, 77);
	assert.deepEqual([...assigned].sort(), active.sort(), 'Active server case assignments');
}

test('each active server case has a function group, including legacy cases with field observations', () => {
	const map = JSON.parse(readFileSync(new URL('../tests/parity/source-map.json', import.meta.url), 'utf8'));
	verifyAssignments(map);
	const pages = map.files['src/index.ts'].filter(group => group.positions.includes('53:50'));
	assert.deepEqual(pages.map(group => group.cases), [['S02-PAGES-01', 'S02-TLS-01']]);
	for (const id of ['S-B0-04-02', 'S-B0-06-05', 'S10-SEND-01', 'S10-DRAIN-01']) {
		const edited = structuredClone(map);
		for (const group of Object.values(edited.files).flat()) {
			group.cases = group.cases.filter(item => item !== id);
		}
		assert.throws(() => verifyAssignments(edited), /Active server case assignments/);
	}
});
