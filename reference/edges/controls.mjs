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
