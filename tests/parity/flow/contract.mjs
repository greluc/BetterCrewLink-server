import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const vectors = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8'));
export const queries = vectors.map(({ id, operation, input }) => ({ id, operation, input }));
export const expected = vectors.map(({ id, expected: output }) => ({ id, output }));

export function compare(answers, reversed) {
	assert.equal(queries.length, 21);
	assert.equal(new Set(queries.map(q => q.id)).size, queries.length);
	assert.deepStrictEqual(answers, reversed ? expected.toReversed() : expected);
}
