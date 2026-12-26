const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { port, channel, length, modes, quietMs } = require('./recipe.json');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const sequence = (n) => Array.from({ length: n }, (_, i) => i + 1);
function expected(mode) {
	const end = port.pending;
	assert.ok(modes.includes(mode));
	const ids = sequence(mode === 'replace' ? 2 : end + 3);
	const udp = mode === 'replace' ? [] : [end + 1, end + 2];
	const order =
		mode === 'replace' ? [2] : mode === 'overtake' ? [...sequence(end - 1), end + 1, end + 2, end, end + 3] : ids;
	return { ids, udp, batches: ids.filter((id) => !udp.includes(id)), order };
}
function requireOrder(actual, expectedIds, stage) {
	assert.equal(actual.length, expectedIds.length, stage + ' count');
	for (const [index, id] of expectedIds.entries()) assert.equal(actual[index].id, id, stage + ' at ' + index);
}
function payload(id, size) {
	const value = Buffer.alloc(size, id % 251);
	value.write('BCL!', 0);
	value.writeUInt32BE(id, 4);
	return value;
}
function checkFrames(events, ids, mode, slots, start, stop) {
	const reference = ids.map((id) => digest(payload(id, length)));
	for (const event of events.filter((e) => 'id' in e)) {
		assert.equal(event.hash, reference[event.id - 1], event.stage + ' bytes ' + event.id);
		assert.equal(event.size, length);
		assert.ok(event.at >= start && event.at <= stop);
		if (!['udpOut', 'udpIn'].includes(event.stage)) {
			assert.equal(event.padding, 0);
		}
		if (!['sent', 'received'].includes(event.stage))
			assert.equal(event.worker, ['portOut', 'input', 'udpOut'].includes(event.stage) ? 0 : 1);
		if (['output', 'received'].includes(event.stage))
			assert.equal(event.channel, mode === 'replace' ? channel.next : channel.right);
		else if (['udpOut', 'udpIn'].includes(event.stage)) assert.deepEqual([event.from, event.to], slots);
		else assert.equal(event.channel, channel.left);
		if (['portOut', 'portIn'].includes(event.stage)) {
			assert.equal(event.key, slots[0] * 65536 + slots[1]);
			assert.equal(event.generation, mode === 'replace' && event.id === 2 ? 2 : 1);
		}
	}
}
function checkControls(at, mode, listeners) {
	for (const i of [0, 1]) {
		const buffers = at('buffer').filter((e) => e.worker === i);
		assert.equal(buffers.length, 1);
		const { before, after, listener } = buffers[0];
		assert.equal(listener, listeners[i]);
		assert.ok(Number.isInteger(before) && before > 0 && Number.isInteger(after) && after > 0);
	}
	if (mode === 'queue' || mode === 'overtake') {
		for (const stage of ['ackOut', 'ackIn'])
			assert.deepEqual(
				at(stage).map((e) => e.count),
				Array(port.pending / port.ack).fill(port.ack)
			);
		const firstAck = at('ackIn')[0];
		assert.ok(firstAck.at > at('received').find((e) => e.id === port.pending + 2).at);
		assert.ok(at('sent').at(-1).at >= at('ackIn').at(-1).at);
	}

	const ackCount = mode === 'replace' ? 0 : port.pending / port.ack;
	const held = at('held');
	assert.equal(held.length, ackCount + Number(mode !== 'queue'));
	assert.equal(held.filter((e) => e.worker === 1 && e.kind === 'ack').length, ackCount);
	assert.equal(held.filter((e) => e.worker === 0 && e.kind === 'data').length, Number(mode !== 'queue'));
	for (const worker of [0, 1]) {
		const expected = worker === 0 ? (mode === 'queue' ? [] : ['data', null]) : mode === 'replace' ? [] : ['ack', null];
		assert.deepEqual(
			at('gate')
				.filter((e) => e.worker === worker)
				.map((e) => e.kind),
			expected
		);
	}
	if (mode === 'replace') {
		const bound = at('bindingIn').find((e) => e.worker === 0 && e.binding === 2);
		assert.ok(bound.at <= at('portIn')[0].at);
	}
}
function checkPaths(events, at, mode, udp, order, release) {
	const sent = at('sent');
	for (const e of at('received')) assert.ok(e.at >= sent[e.id - 1].at);
	assert.ok(release[0].at - at('received').at(-1).at >= (quietMs - 5) * 1000);

	const lanes = new Map();
	for (const entry of events.filter((e) => 'id' in e)) {
		const lane = lanes.get(entry.id) ?? {};
		lane[entry.stage] = entry.at;
		lanes.set(entry.id, lane);
	}
	for (const [id, lane] of lanes) {
		const path = udp.includes(id) ? ['udpOut', 'udpIn'] : ['portOut', 'portIn'];
		const stages = ['sent', 'input', ...path, ...(order.includes(id) ? ['output', 'received'] : [])];
		for (let i = 1; i < stages.length; i++) assert.ok(lane[stages[i - 1]] <= lane[stages[i]], stages[i] + ' ' + id);
	}
	const reverse = at('bindingIn')
		.filter((e) => e.worker === 1)
		.map((e) => e.binding);
	assert.deepEqual(reverse, [1, null]);
	const bindings = at('bindingIn')
		.filter((e) => e.worker === 0)
		.map((e) => e.binding);
	assert.deepEqual(bindings, mode === 'replace' ? [1, null, 2, null] : [1, null]);
}
function verify(run) {
	const { mode, events, listeners, slots } = run;
	const { ids, udp, batches, order } = expected(mode);
	const at = (stage) => events.filter((e) => e.stage === stage);
	assert.equal(listeners.length, 2);
	assert.equal(slots.length, 2);
	assert.ok(events.every((e) => Number.isSafeInteger(e.at) && e.at >= 0));
	assert.equal(new Set([...listeners, ...slots]).size, 4);
	for (const p of [...listeners, ...slots]) assert.ok(Number.isInteger(p) && p > 0 && p < 65536);
	requireOrder(at('sent'), ids, 'sent');
	const start = at('sent')[0].at,
		release = at('release'),
		end = at('end');
	assert.equal(release.length, 1);
	assert.equal(end.length, 1);
	assert.ok(end[0].at - release[0].at >= (quietMs - 5) * 1000);
	assert.equal(at('ready').length, 2);

	requireOrder(at('input'), ids, 'input');
	for (const stage of ['udpOut', 'udpIn']) requireOrder(at(stage), udp, stage);
	for (const stage of ['portOut', 'portIn']) requireOrder(at(stage), batches, stage);
	requireOrder(at('output'), order, 'output');
	requireOrder(at('received'), order, 'received');
	checkFrames(events, ids, mode, slots, start, release[0].at);
	checkControls(at, mode, listeners);
	checkPaths(events, at, mode, udp, order, release);
	const arrivals = at('received').map((e) => e.id);
	return {
		sent: ids.length,
		received: order.length,
		udp: udp.length,
		worker: batches.length,
		ordered: arrivals.every((id, i) => i === 0 || arrivals[i - 1] < id),
	};
}
module.exports = { verify };
