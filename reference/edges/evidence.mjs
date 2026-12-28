import assert from 'node:assert/strict';
import { ranges } from '../coverage/verify.mjs';

function validate(samples, modules, isolated) {
	assert.ok(Array.isArray(samples) && samples.length);
	for (const { path, isolated: copy, blocks } of samples) {
		assert.equal(copy, isolated);
		assert.ok(Object.hasOwn(modules, path));
		const functions = blocks.map(([functionName, isBlockCoverage, spans]) => ({
			functionName,
			isBlockCoverage,
			ranges: spans.map(([startOffset, endOffset, count]) => ({ startOffset, endOffset, count })),
		}));
		assert.deepEqual(ranges(functions, modules[path].length), blocks);
		assert.ok(blocks[0][2][0][2] > 0, path);
	}
}
function target(name, { source }) {
	// A failed worker can exit before V8 writes its own counters.
	if (name === 'pool') return 'dist/relayPool.js';
	return source.replace(/^src\//, 'dist/').replace(/\.ts:\d+$/, '.js');
}
export function verifyMeasurements(name, cases, batch, runs, individual, modules) {
	assert.deepEqual(Object.keys(runs), ['original', 'changed', 'repeat']);
	assert.ok(Array.isArray(individual));
	const pairs = [...batch.original, ...batch.changed];
	assert.equal(batch.original.length, cases.length);
	assert.equal(batch.changed.length, cases.length);
	assert.equal(individual.length, pairs.length);
	const isolated = name === 'startup';
	const paths = (samples) => samples.map((s) => s.path).sort();
	for (const samples of Object.values(runs)) {
		validate(samples, modules, isolated);
		if (name !== 'pool' && !isolated) assert.deepEqual(paths(samples), paths(runs.original));
		for (const item of cases)
			assert.ok(
				samples.some((s) => s.path === target(name, item)),
				item.id
			);
	}
	for (const [i, expected] of pairs.entries()) {
		const item = cases[i % cases.length];
		const { captures, ...row } = individual[i];
		assert.deepEqual(row, expected, expected.id);
		validate(captures, modules, isolated);
		assert.ok(
			captures.some((s) => s.path === target(name, item)),
			item.id
		);
	}
	if (isolated) {
		for (const [phase, samples] of Object.entries(runs))
			assert.equal(samples.filter((s) => s.path === 'dist/index.js').length, batch[phase].length);
		for (const { captures } of individual) assert.equal(captures.filter((s) => s.path === 'dist/index.js').length, 1);
	}
}
