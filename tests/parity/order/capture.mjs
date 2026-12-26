import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { startRelayPool } from '../../../dist/relayPool.js';
import { profile, readInputs } from '../../../reference/inputs.mjs';
import { pool, ports } from '../lib/relay.cjs';
import { endpoint } from '../lib/turn.cjs';
import { receiver, review, rounds, sizes } from './result.mjs';

const sender = 0x4000;
const bindingDelayMs = 150;
const target = process.env.BCL_ORDER_REPORT;
assert.ok(target, 'Set BCL_ORDER_REPORT to a new report path');

function payload(id, length) {
	const frame = Buffer.alloc(length, id % 251);
	frame.writeUInt32BE(0x42434c21);
	frame.writeUInt32BE(id, 4);
	return frame;
}

function record({ channel, payload }) {
	return {
		id: payload.readUInt32BE(4),
		bytes: payload.length,
		digest: createHash('sha256').update(payload).digest('hex'),
		channel,
	};
}

async function observe(t, workers) {
	const listeners = await ports(t, workers);
	const relay = await startRelayPool(pool(listeners).integratedRelay, '127.0.0.1');
	try {
		const a = await endpoint(t, listeners[0]);
		const b = await endpoint(t, listeners.at(-1));
		const slots = [(await a.allocate()).port, (await b.allocate()).port];
		await a.channel(sender, slots[1]);
		await b.channel(receiver, slots[0]);
		await delay(bindingDelayMs);
		const arrivals = [];
		for (let round = 0; round < rounds; round++) {
			for (const [leftBytes, rightBytes] of sizes) {
				const id = 2 * arrivals.length + 1;
				const first = payload(id, leftBytes);
				const second = payload(id + 1, rightBytes);
				const pair = await b.receive(() => {
					a.send(sender, first, 3);
					a.send(sender, second, 1);
				}, 2);
				arrivals.push(pair.map(record));
			}
		}
		assert.equal(await a.refresh(0), 0);
		assert.equal(await b.refresh(0), 0);
		return { listeners, slots, arrivals };
	} finally {
		await relay.stop();
	}
}

test('capture paired relay arrivals without waiting between sends', { timeout: 90000 }, async t => {
	const reference = profile(readInputs());
	const samples = [await observe(t, 1), await observe(t, 2)];
	const inverted = review(samples);
	const ordered = inverted.every(indices => indices.length === 0);
	const report = { ...reference, sizes, rounds, samples, inverted, ordered };
	writeFileSync(target, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
	t.diagnostic('Inverted pairs by worker count: ' + JSON.stringify(inverted));
});
