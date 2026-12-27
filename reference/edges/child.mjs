import assert from 'node:assert/strict';
import process from 'node:process';
import { catalogue } from './catalogue.mjs';
import { opaque } from './verify.mjs';

const [group, phase] = process.argv.slice(2);
const { original, changed, execute } = await catalogue(group);
const queries = { original, changed, repeat: opaque([...original, ...changed]) }[phase];
const rows = [];
for (const { id, operation, input } of queries) {
	const output = await execute({ operation, input: structuredClone(input) });
	const row = { id, output };
	assert.deepEqual(row, JSON.parse(JSON.stringify(row)), id);
	rows.push(row);
}
process.stdout.write(JSON.stringify(rows));
