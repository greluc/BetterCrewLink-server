import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compare, queries } from './contract.mjs';

const rows = JSON.parse(readFileSync(new URL('./vectors.json', import.meta.url), 'utf8'));
const baseline = rows.map(({ id, expected: output }) => ({ id, output }));

test('all server observations are required in request order', () => {
	assert.deepEqual(queries.map(q => q.id), baseline.map(r => r.id));
	compare(baseline, false);
	compare(baseline.toReversed(), true);
	for (const invalid of [baseline.slice(1), [...baseline, baseline[0]], baseline.toReversed()]) {
		assert.throws(() => compare(invalid, false), assert.AssertionError);
	}
	for (const [i, record] of baseline.entries()) {
		const other = baseline.find((item, j) => rows[i].operation === rows[j].operation &&
			JSON.stringify(item.output) !== JSON.stringify(record.output));
		assert.ok(other, record.id);
		const changed = baseline.with(i, { ...record, output: other.output });
		assert.throws(() => compare(changed, false), assert.AssertionError);
	}
});
