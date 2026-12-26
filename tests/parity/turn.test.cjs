const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { server } = require('./lib/server.cjs');
const { bind, ports, pool } = require('./lib/relay.cjs');
const { endpoint, observe } = require('./lib/turn.cjs');

async function listeners(t, count) {
	const active = await ports(t, count);
	await server(t, { config: pool(active) });
	return active;
}

test('S08-ALLOCATE-01 retransmission, renewal, release and expiry preserve allocation identity', async (t) => {
	const [port] = await listeners(t, 1);
	const peer = await endpoint(t, port);
	const [first, ...duplicates] = await peer.overlapping();
	for (const duplicate of duplicates) assert.deepStrictEqual(duplicate, first);
	assert.equal(first.lifetime, 600);
	assert.deepStrictEqual(await peer.repeat(), first);
	await peer.rejectAllocation(437);
	assert.equal(await peer.refresh(120), 120);
	assert.equal(await peer.refresh(0), 0);
	await peer.allocate();
	assert.equal(await peer.refresh(1), 1);
	await delay(1250);
	await peer.allocate();
	assert.equal(await peer.refresh(0), 0);
});

const firstChannel = 0x4000;
const secondChannel = 0x4001;
const marker = Buffer.from([0x61, 0x00, 0xfe, 0x32, 0xdd]);
const answer = Buffer.from([0x09, 0x00, 0x01]);

test('S09-CHANNEL-01 channel renewal, padding, duplicate binding rejection and permission release', async (t) => {
	const [listener] = await listeners(t, 1);
	const peer = await endpoint(t, listener);
	const relay = await peer.allocate();
	const plain = await bind(t);
	const port = plain.address().port;
	plain.connect(relay.port, '127.0.0.1');
	await peer.channel(firstChannel, port);
	await peer.channel(firstChannel, port);
	await peer.channel(secondChannel, port, 400);
	assert.deepStrictEqual(await peer.repeat(), relay);
	const packets = await observe(plain, () => {
		peer.send(secondChannel, answer);
		peer.send(firstChannel, answer, 4);
		peer.send(firstChannel, marker, 3);
	}, 1);
	assert.deepStrictEqual(packets, [marker]);
	assert.deepStrictEqual(await peer.receive(() => plain.send(answer), 1), [{ channel: firstChannel, payload: answer }]);
	assert.equal(await peer.refresh(0), 0);
	assert.deepStrictEqual(await observe(plain, () => peer.send(firstChannel, answer), 0), []);
});

for (const [mode, workers] of [['SAME', 1], ['SPLIT', 2]]) {
	test('S10-' + mode + '-01 reciprocal bindings deliver distinct payloads and retire old channels', async (t) => {
		const [left, right = left] = await listeners(t, workers);
		const a = await endpoint(t, left);
		const b = await endpoint(t, right);
		const pa = await a.allocate();
		const pb = await b.allocate();
		assert.notEqual(pa.port, pb.port);
		await a.channel(firstChannel, pb.port);
		await b.channel(secondChannel, pa.port);
		const inbound = await b.receive(() => {
			a.send(firstChannel, marker, 3);
			a.send(firstChannel, answer);
		}, 2);
		assert.deepStrictEqual(inbound, [
			{ channel: secondChannel, payload: marker }, { channel: secondChannel, payload: answer },
		]);
		const payloads = Array.from({ length: 72 }, (_, index) => Buffer.from([0x11, index]));
		const batch = await b.receive(() => {
			for (const payload of payloads) a.send(firstChannel, payload);
		}, payloads.length);
		assert.deepStrictEqual(batch, payloads.map((payload) => ({ channel: secondChannel, payload })));
		// A single frame larger than a worker batch takes the ordinary UDP path between workers.
		const large = Buffer.alloc(4097, 0x11);
		assert.deepStrictEqual(await b.receive(() => a.send(firstChannel, large), 1),
			[{ channel: secondChannel, payload: large }]);
		assert.deepStrictEqual(await a.receive(() => b.send(secondChannel, answer), 1),
			[{ channel: firstChannel, payload: answer }]);
		assert.equal(await a.refresh(0), 0);
		assert.deepStrictEqual(await b.receive(() => a.send(firstChannel, marker), 0), []);
		assert.equal(await b.refresh(0), 0);
	});
}

async function recoverFromFullRange(t) {
	const held = await bind(t);
	const slot = held.address().port;
	const [listener] = await ports(t, 1);
	const config = pool([listener]);
	config.integratedRelay.minPort = slot;
	config.integratedRelay.maxPort = slot;
	await server(t, { config });
	const client = await endpoint(t, listener);
	await client.rejectAllocation(508);
	await new Promise((resolve) => held.close(resolve));
	assert.equal((await client.allocate()).port, slot);
	assert.equal(await client.refresh(0), 0);
}

test('S08-INDEPENDENT-01 releasing one allocation leaves an unrelated renewal active', async (t) => {
	const [listener] = await listeners(t, 1);
	const a = await endpoint(t, listener);
	const b = await endpoint(t, listener);
	const [left, right] = await Promise.all([a.allocate(), b.allocate()]);
	assert.notEqual(left.port, right.port);
	assert.equal(await a.refresh(0), 0);
	assert.equal(await b.refresh(120), 120);
	assert.deepStrictEqual(await b.repeat(), right);
	await a.allocate();
	assert.equal(await a.refresh(0), 0);
	assert.equal(await b.refresh(0), 0);
	await recoverFromFullRange(t);
});

test('S09-RETURN-01 only the bound endpoint receives the payload and renewal preserves its channel', async (t) => {
	const [listener] = await listeners(t, 1);
	const peer = await endpoint(t, listener);
	const relay = await peer.allocate();
	const plain = await bind(t);
	const other = await bind(t);
	plain.connect(relay.port, '127.0.0.1');
	await peer.channel(firstChannel, plain.address().port);
	await peer.channel(firstChannel, other.address().port, 400);
	assert.equal(await peer.refresh(120), 120);
	const leaked = await observe(other, () => peer.send(firstChannel, answer), 0);
	assert.deepStrictEqual(leaked, []);
	assert.deepStrictEqual(await observe(plain, () => peer.send(firstChannel, marker), 1), [marker]);
	assert.deepStrictEqual(await peer.receive(() => plain.send(answer), 1), [{ channel: firstChannel, payload: answer }]);
	assert.equal(await peer.refresh(0), 0);
});
