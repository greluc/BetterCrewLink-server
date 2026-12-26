import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { verify } from './oracle.cjs';
import { review } from './result.mjs';
const report = JSON.parse(readFileSync(process.env.BCL_DELIVERY_REPORT, 'utf8'));
assert.deepEqual(report, review(report.samples));
function reject(mode, stage, mutate) {
	const sample = structuredClone(report.samples.find((s) => s.mode === mode));
	const row = sample.events.find((e) => e.stage === stage);
	assert.ok(row);
	mutate(row, sample.events);
	assert.throws(() => verify(sample), assert.AssertionError);
}
test('distinguish worker delivery, UDP fallback and resumed delivery', () => {
	reject('queue', 'portOut', (row) => (row.worker = 1));
	reject('queue', 'udpIn', (row) => (row.from = 0));
	reject('queue', 'ackIn', (row) => row.count++);
	reject('queue', 'received', (row, events) => events.push(row));
	reject('queue', 'received', (row, events) => events.splice(events.indexOf(row), 1));
});
test('preserve the delayed arrival and compare its content', () => {
	reject('overtake', 'received', (row) => (row.hash = ''));
	reject('overtake', 'held', (row) => (row.kind = 'unknown'));
	reject('overtake', 'received', (row, events) =>
		events.filter((e) => e.stage === 'received').forEach((e, i) => (e.id = i + 1))
	);
});
test('keep stale frames off the replacement channel', () => {
	reject('replace', 'portIn', (row) => row.generation++);
	reject('replace', 'received', (row) => row.channel--);
	reject('replace', 'received', (row) => row.id--);
	reject('replace', 'bindingIn', (row) => (row.binding = 3));
});
