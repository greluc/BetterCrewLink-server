import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { variant, verify } from './verify.mjs';

export const groups = [
	'signal',
	'lobby',
	'config',
	'channel',
	'allocation',
	'datagram',
	'pool',
	'startup',
	'lifecycle',
];
export async function catalogue(group) {
	assert.ok(groups.includes(group));
	const { cases, vary, execute } = await import('./' + group + '/index.mjs');
	const original = cases.map(({ id, source, operation, vector }) => {
		assert.match(id, /^[SP]\d{2}-[A-Z]+-\d{2}$/);
		assert.match(source, /^src\/[A-Za-z/]+\.ts:[1-9]\d*$/);
		const [file, line] = source.split(':');
		assert.ok(readFileSync(file, 'utf8').split('\n')[line - 1]?.trim(), source);
		assert.deepEqual(vector, JSON.parse(JSON.stringify(vector)));
		return { id, operation, input: structuredClone(vector.input) };
	});
	const changed = original.map((row) => variant(row, vary));
	return { cases, original, changed, execute };
}

export async function collect(batches, legacy) {
	const requests = [],
		responses = [];
	assert.deepEqual(Object.keys(batches), groups);
	for (const key of groups) {
		const { cases, original, changed } = await catalogue(key);
		const batch = batches[key];
		verify(cases, batch);
		requests.push(...original, ...changed);
		responses.push(...batch.original, ...batch.changed);
	}
	const ids = [...legacy, ...requests].map((row) => row.id);
	assert.equal(ids.length, new Set(ids).size);
	return { requests, responses };
}
