const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');
const { port, channel, length, bursts, quietMs } = require('./recipe.json');
const { record, now } = require('./frames.cjs');
const { session } = require('./fixture.cjs');
function send(s, id) {
	const data = Buffer.alloc(length, id % 251);
	data.writeUInt32BE(0x42434c21);
	data.writeUInt32BE(id, 4);
	s.events.push(record('sent', data, { channel: channel.left, padding: 0 }));
	s.a.send(channel.left, data);
}
async function deliver(s, first, last = first) {
	const count = s.rows('received').length + last - first + 1;
	for (let id = first; id <= last; id++) send(s, id);
	await s.until(() => s.rows('received').length >= count, 'delivery ' + last);
}
async function congest(s, holdLast) {
	await s.gate(1, 'ack');
	const n = port.pending;
	const limit = n - Number(holdLast);
	for (let start = 1; start <= limit; start += bursts) await deliver(s, start, Math.min(start + bursts - 1, limit));
	if (holdLast) {
		await s.gate(0, 'data');
		send(s, n);
		await s.until(() => s.rows('held').some((e) => e.kind === 'data'), 'last batch');
	}
	await deliver(s, n + 1);
	await deliver(s, n + 2);
	if (holdLast) {
		await s.gate(0, null);
		await s.until(() => s.rows('received').length === n + 2, 'last delivery');
	}
	const total = (stage) => s.rows(stage).reduce((sum, e) => sum + e.count, 0);
	await s.until(() => total('ackOut') === n, 'queued acknowledgements');
	await s.gate(1, null);
	await s.until(() => total('ackIn') === n, 'credit');
	await deliver(s, n + 3);
}
async function replace(s) {
	await s.gate(0, 'data');
	send(s, 1);
	await s.until(() => s.rows('held').length === 1, 'old batch');
	assert.equal(await s.b.refresh(0), 0);
	await s.until(() => s.rows('bindingIn').some((e) => e.binding === null), 'unbound');
	assert.equal((await s.b.allocate()).port, s.slots[1]);
	await s.b.channel(channel.next, s.slots[0]);
	await s.until(() => s.rows('bindingIn').some((e) => e.binding === 2), 'rebound');
	await s.gate(0, null);
	await s.until(() => s.rows('portIn').length === 1, 'old frame delivered to worker');
	await deliver(s, 2);
}
async function measure(t, mode) {
	const s = await session(t, mode);
	if (mode === 'replace') await replace(s);
	else await congest(s, mode === 'overtake');
	await pause(quietMs);
	s.events.push({ stage: 'release', at: now() });
	assert.equal(await s.a.refresh(0), 0);
	assert.equal(await s.b.refresh(0), 0);
	await s.until(
		() => s.rows('bindingIn').filter((e) => e.binding === null).length === (mode === 'replace' ? 3 : 2),
		'release'
	);
	await pause(quietMs);
	s.events.push({ stage: 'end', at: now() });
	return s.run;
}
module.exports = { measure };
