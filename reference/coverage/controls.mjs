import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkModules, ranges, checkGroups } from './verify.mjs';
import single from './single.mjs';

const file = 'dist/server.js';
const functions = [{
	functionName: 'run', isBlockCoverage: true,
	ranges: [{ startOffset: 0, endOffset: 8, count: 1 }, { startOffset: 2, endOffset: 6, count: 0 }],
}];

test('preserve unexecuted blocks and reject invalid V8 boundaries or counts', () => {
	assert.deepEqual(ranges(functions, 8), [['run', true, [[0, 8, 1], [2, 6, 0]]]]);
	assert.throws(() => ranges([], 8));
	for (const change of [{ startOffset: -1 }, { endOffset: 9 }, { startOffset: 6 }, { count: -1 }, { count: 0.1 }]) {
		const edited = structuredClone(functions);
		Object.assign(edited[0].ranges[1], change);
		assert.throws(() => ranges(edited, 8), assert.AssertionError);
	}
});

test('require each module in its own process context even when a local copy was observed', () => {
	const expected = { direct: [file], isolated: [file] };
	const local = { path: file, isolated: false };
	const child = { path: file, isolated: true };
	checkModules(expected, [child, local, child]);
	for (const invalid of [[], [local], [child], [child, local, { ...local, path: 'dist/other.js' }]]) {
		assert.throws(() => checkModules(expected, invalid), assert.AssertionError);
	}
});

test('reject missing, foreign and duplicate assignments', () => {
	const cases = [{ id: 'one' }, { id: 'two' }];
	const group = { direct: [file], isolated: [], ids: ['one', 'two'] };
	assert.deepEqual([...checkGroups(cases, [group]).keys()], ['one', 'two']);
	for (const ids of [['one'], ['one', 'two', 'one'], ['one', 'three']]) {
		assert.throws(() => checkGroups(cases, [{ ...group, ids }]), assert.AssertionError);
	}
});

test('only one passing leaf can identify a capture', async () => {
	const data = { file: import.meta.filename, name: 'leaf' };
	const pass = { type: 'test:pass', data };
	const collect = events => Array.fromAsync(single(events));
	const result = await collect([pass]);
	assert.deepEqual(JSON.parse(result[0]), { title: 'leaf', file: 'reference/coverage/controls.mjs' });
	for (const events of [[], [pass, pass], [{ ...pass, data: { ...data, skip: true } }],
		[{ ...pass, data: { ...data, todo: true } }], [{ type: 'test:fail', data: { details: { error: new Error('failed') } } }]]) {
		await assert.rejects(collect(events));
	}
});

test('each supplemental case executes a function in its own target module', async () => {
	const { checkTarget } = await import('./supplement.mjs');
	const path = 'dist/signaling.js';
	const module = ['', true, [[0, 100, 1]]];
	const active = ['listen', true, [[10, 90, 1]]];
	const sample = { path, isolated: false, blocks: [module, active] };
	checkTarget('ProtocolFlow.voice', [sample]);
	for (const patch of [
		{ path: 'dist/other.js' },
		{ isolated: true },
		{ blocks: [module] },
		{ blocks: [module, ['listen', true, [[10, 90, 0]]]] },
	]) assert.throws(() => checkTarget('ProtocolFlow.voice', [{ ...sample, ...patch }]), assert.AssertionError);
	assert.throws(() => checkTarget('unknown', [sample]), assert.AssertionError);
});

test('invalid relay settings stop in the parser before pool startup', async () => {
	const { checkTarget } = await import('./supplement.mjs');
	const sample = (name, fn) => ({
		path: 'dist/' + name + '.js',
		isolated: false,
		blocks: [['', true, [[0, 100, 1]]], [fn, true, [[20, 90, 1]]]],
	});
	const parser = sample('peerConfig', 'parsePeerConfig');
	const pool = sample('relayPool', 'startRelayPool');
	const check = (samples) => checkTarget('ProtocolFlow.relay', samples, { error: 'invalid' });
	check([parser]);
	assert.throws(() => check([pool]), assert.AssertionError);
	assert.throws(() => check([parser, pool]), assert.AssertionError);
	assert.throws(() => checkTarget('ProtocolFlow.relay', [parser], {}), assert.AssertionError);
});
