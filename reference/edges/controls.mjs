import { verifyMeasurements } from './evidence.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, variant, verify } from './verify.mjs';

const record = {
	id: 'S05-EXAMPLE-01',
	operation: 'example',
	vector: { input: { list: [1, 2], flag: true }, expected: { rows: [], flag: false } },
};
const query = { id: record.id, operation: record.operation, input: record.vector.input };
const vary = ({ input }) => {
	input.list.pop();
};
const expected = [{ id: record.id, output: record.vector.expected }];
const changed = [{ id: 'variant-' + record.id, output: { rows: [1], flag: false } }];
const batch = {
	original: expected,
	changed,
	repeat: [
		{ id: 'probe-0', output: changed[0].output },
		{ id: 'probe-1', output: expected[0].output },
	],
};

test('changing one nested value leaves the original intact', () => {
	const next = variant(query, vary);
	assert.deepEqual(next.input.list, [1]);
	assert.deepEqual(query.input.list, [1, 2]);
	assert.throws(() => variant(query, () => {}), assert.AssertionError);
	assert.throws(
		() =>
			variant(query, (q) => {
				vary(q);
				q.input.list[0] = 4;
			}),
		assert.AssertionError
	);
});
test('replies preserve order, identity and field types', () => {
	const rows = [...expected, ...changed];
	compare(rows, structuredClone(rows));
	for (const sample of [
		[],
		rows.slice(0, 1),
		rows.toReversed(),
		[...expected, ...expected],
		[...rows, ...expected],
		[{ ...expected[0], output: { rows: [], flag: 0 } }, ...changed],
	]) {
		assert.throws(() => compare(rows, sample), assert.AssertionError);
	}
});
test('rejects insensitive answers and inconsistent repeats', () => {
	verify([record], batch);
	const insensitive = [{ ...changed[0], output: expected[0].output }];
	for (const patch of [
		{ changed: insensitive, repeat: batch.repeat.map((r) => ({ ...r, output: expected[0].output })) },
		{ repeat: batch.repeat.toReversed() },
		{ original: [] },
		{ changed: [] },
	])
		assert.throws(() => verify([record], { ...batch, ...patch }), assert.AssertionError);
});

test('requires a separate active capture and the matching reply for each input', () => {
	const path = 'dist/example.js';
	const modules = { [path]: { length: 20 }, 'dist/other.js': { length: 20 } };
	const sample = { path, isolated: false, blocks: [['', true, [[0, 20, 1]]]] };
	const captured = [sample];
	const runs = { original: captured, changed: captured, repeat: captured };
	const single = { ...expected[0], captures: captured };
	const check = (rows, phases = runs) =>
		verifyMeasurements('signal', [{ ...record, source: 'src/example.ts:1' }], batch, phases, rows, modules);
	const alternative = { ...changed[0], captures: captured };
	check([single, alternative]);
	for (const rows of [[single], [alternative, single], [single, single], [single, { ...alternative, captures: [] }]])
		assert.throws(() => check(rows), assert.AssertionError);
	for (const rows of [
		[],
		[single, single],
		[{ ...single, id: 'other' }],
		[{ ...single, output: {} }],
		[{ ...single, captures: [] }],
		...[
			{ isolated: true },
			{ path: 'dist/other.js' },
			{ blocks: [['', true, [[0, 20, 0]]]] },
			{ blocks: [['', true, [[0, 21, 1]]]] },
		].map((patch) => [{ ...single, captures: [{ ...sample, ...patch }] }]),
	])
		assert.throws(() => check([...rows, alternative]), assert.AssertionError);
	assert.throws(() => check([single, alternative], { ...runs, changed: [] }), assert.AssertionError);
});

test('requires the stated second answer even if a wrong answer repeats consistently', () => {
	const alternative = { input: { list: [1], flag: true }, expected: changed[0].output };
	const pair = { ...record, field: 'Listing/title', alternative };
	verify([pair], batch);
	const wrong = { ...pair, alternative: { ...alternative, expected: { rows: [99] } } };
	assert.throws(() => verify([wrong], batch), assert.AssertionError);
});
test('only an explicit invariant with two expectations may have identical replies', () => {
	const invariant = {
		...record,
		field: 'Listing/id',
		invariant: true,
		alternative: { input: { list: [1], flag: true }, expected: record.vector.expected },
	};
	const same = {
		original: expected,
		changed: [{ ...changed[0], output: expected[0].output }],
		repeat: batch.repeat.map((r) => ({ ...r, output: expected[0].output })),
	};
	verify([invariant], same);
	assert.throws(() => verify([{ ...invariant, invariant: false }], same), assert.AssertionError);
	assert.throws(() => verify([{ ...record, invariant: true }], same), assert.AssertionError);
	assert.throws(() => verify([invariant], batch), assert.AssertionError);
});
