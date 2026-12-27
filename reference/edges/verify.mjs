import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

function difference(a, b) {
	if (isDeepStrictEqual(a, b)) return 0;
	if (
		a === null ||
		b === null ||
		typeof a !== 'object' ||
		typeof b !== 'object' ||
		Array.isArray(a) !== Array.isArray(b)
	)
		return 1;
	let count = 0;
	for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) count += difference(a[k], b[k]);
	return count;
}
export function variant(query, vary) {
	const copy = structuredClone(query);
	vary(copy);
	assert.deepEqual(copy, { ...query, input: copy.input });
	assert.equal(difference(copy.input, query.input), 1, query.id);
	assert.deepEqual(copy, JSON.parse(JSON.stringify(copy)));
	return { ...copy, id: 'variant-' + copy.id };
}

export function opaque(rows) {
	return rows.toReversed().map((row, i) => ({ ...row, id: 'probe-' + i }));
}
export function compare(expected, actual) {
	assert.ok(expected.length);
	assert.equal(new Set(expected.map((r) => r.id)).size, expected.length);
	assert.equal(actual.length, expected.length);
	for (const [i, row] of expected.entries()) assert.deepEqual(actual[i], row, row.id);
}
export function verify(cases, { original, changed, repeat }) {
	const expected = cases.map(({ id, vector }) => ({ id, output: vector.expected }));
	compare(expected, original);
	assert.equal(changed.length, original.length);
	for (const [i, row] of changed.entries()) {
		assert.deepEqual(Object.keys(row).sort(), ['id', 'output']);
		assert.equal(row.id, 'variant-' + cases[i].id);
		const { alternative, invariant = false } = cases[i];
		if (alternative) assert.deepEqual(row.output, alternative.expected, row.id);
		if (invariant) {
			assert.ok(alternative, row.id);
			assert.deepEqual(row.output, original[i].output, row.id);
		} else assert.notDeepEqual(row.output, original[i].output, row.id);
	}
	compare(opaque([...original, ...changed]), repeat);
}
