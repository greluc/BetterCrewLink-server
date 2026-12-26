const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { server } = require('./lib/server.cjs');
const { session, open, fence, get, ack, responseDeadline, lateEventWindow } = require('./lib/session.cjs');

async function rooms(t) {
	const url = await server(t);
	const room = await session(t, url, ['A', 'B', 'C']);
	const { A, B } = room.ids;
	const a = { playerId: 1, clientId: 31 };
	const b = { playerId: 2, clientId: 32 };
	await room.step('A', ['join', 'ROOM', 1, 31], { A: [['setClients', {}]] });
	await room.step('B', ['join', 'ROOM', 2, 32], {
		A: [['join', B, b]], B: [['setClients', { [A]: a }]],
	});
	await room.step('C', ['join', 'OBS123456', 2, 32], { C: [['setClients', {}]] });
	return { room, a, b };
}

test('P01-WIRE-01 early candidates, competing offers and late answers preserve the wire payload', async (t) => {
	const { room, a, b } = await rooms(t);
	const { A, B, C } = room.ids;
	const early = { type: 'candidate', candidate: { candidate: '', sdpMid: null, sdpMLineIndex: 0 } };
	const offer = { type: 'offer', sdp: 'one', connectionId: 'v1' };
	const other = { type: 'offer', sdp: 'two' };
	const late = { type: 'answer', sdp: 'answer', connectionId: 'previous' };
	for (const data of [early, offer, offer]) {
		await room.step('A', ['signal', { to: B, data }], { B: [['signal', { from: A, client: a, data }]] });
	}
	for (const data of [other, late]) {
		await room.step('B', ['signal', { to: A, data }], { A: [['signal', { from: B, client: b, data }]] });
	}
	for (const data of [{}, { ...offer, sdp: '' }, { ...offer, connectionId: 1 },
		{ ...offer, overlayState: {} }, { type: 'candidate', candidate: { candidate: 'a', sdpMLineIndex: -1 } }]) {
		await room.step('A', ['signal', { to: B, data }], {});
	}
	await room.step('A', ['signal', { to: C, data: offer }], {});
	await room.step('A', ['gameinfo', { meeting: true }], {});
	await room.counts(3, 2);
	await room.finish();
});

test('S04-OBS-01 voice activity is room-local and overlays use an independent recipient', async (t) => {
	const { room, a } = await rooms(t);
	const { A } = room.ids;
	for (const activity of [true, false]) {
		await room.step('A', ['VAD', activity], { B: [['VAD', { activity, client: a, socketId: A }]] });
	}
	await room.step('A', ['VAD', 'yes'], {});
	const overlay = {
		overlayState: { players: [1, 2] }, otherTalking: {}, otherDead: {},
		localTalking: false, localIsAlive: true, mod: 'NONE', oldMeetingHud: false,
	};
	const data = { ...overlay, ignored: true };
	await room.step('A', ['signal', { to: 'OBS12345', data }], {});
	await room.step('A', ['signal', { to: 'OBS123456', data }], {
		C: [['signal', { from: A, client: a, data: overlay }]],
	});
	await room.finish();
});

test('S04-UPGRADE-01 polling upgrades to WebSocket without a second peer configuration', async (t) => {
	const url = await server(t);
	const { socket, events, initialTransport } = await open(t, url, { transports: ['polling', 'websocket'] });
	assert.equal(initialTransport, 'polling');
	const engine = socket.io.engine;
	if (engine.transport.name === 'polling') await once(engine, 'upgrade', { signal: AbortSignal.timeout(responseDeadline) });
	assert.equal(engine.transport.name, 'websocket');
	await fence(socket);
	assert.deepStrictEqual(events, [['clientPeerConfig', { forceRelayOnly: false, iceServers: [] }]]);
	assert.equal((await get(url, '/health')).connectionCount, 1);
});

test('S04-JOIN-01 invalid player identity disconnects the sender before membership', async (t) => {
	const url = await server(t);
	const { socket, events } = await open(t, url);
	await fence(socket);
	events.splice(0);
	const closed = once(socket, 'disconnect', { signal: AbortSignal.timeout(responseDeadline) });
	socket.emit('join', 'ROOM', 1.5, 10);
	await closed;
	assert.deepStrictEqual(events, [['disconnect', 'io server disconnect']]);
	const status = await get(url, '/health');
	assert.equal(status.connectionCount, 0);
	assert.equal(status.lobbiesCount, 0);
});

test('P02-PROBE-01 capabilities are answered once without peer configuration or membership', async (t) => {
	const url = await server(t);
	const { socket, events } = await open(t, url, { auth: { capabilitiesOnly: true } });
	socket.emit('join', 'ROOM', 1, 11, true);
	const reply = await ack(socket, 'voice_capabilities');
	assert.equal(reply.length, 1);
	assert.equal(reply[0].signaling, 1);
	await assert.rejects(socket.timeout(lateEventWindow).emitWithAck('voice_capabilities'), /timed out/);
	assert.ok(socket.connected);
	assert.deepStrictEqual(events, []);
	const status = await get(url, '/health');
	assert.equal(status.connectionCount, 1);
	assert.equal(status.lobbiesCount, 0);
});

test('S04-NAMESPACE-01 unknown namespace is rejected before receiving peer settings', async (t) => {
	const url = await server(t);
	await assert.rejects(open(t, url + '/absent'), /Invalid namespace/);
	assert.equal((await get(url, '/health')).connectionCount, 0);
});

test('S04-EIO3-01 legacy polling opens a session with a WebSocket upgrade', async (t) => {
	const url = await server(t);
	const endpoint = url + '/socket.io/?transport=polling&EIO=3';
	const openResponse = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(responseDeadline) });
	assert.equal(openResponse.status, 200);
	const payload = await openResponse.text();
	const prefix = /^(\d+):0/.exec(payload);
	assert.ok(prefix);
	const packet = payload.slice(prefix[0].length, prefix[0].length - 1 + Number(prefix[1]));
	const handshake = JSON.parse(packet);
	assert.ok(handshake.sid);
	assert.deepStrictEqual(handshake.upgrades, ['websocket']);
	const closed = await fetch(endpoint + '&sid=' + encodeURIComponent(handshake.sid), {
		method: 'POST', body: '1:1', redirect: 'error', signal: AbortSignal.timeout(responseDeadline),
	});
	assert.equal(closed.status, 200);
	assert.equal(await closed.text(), 'ok');
});

test('P01-CROSS-01 simultaneous offers reach their own recipients and preserve connection IDs', async (t) => {
	const { room, a, b } = await rooms(t);
	const { A, B } = room.ids;
	const left = { type: 'offer', sdp: 'left', connectionId: 'v1' };
	const right = { type: 'offer', sdp: 'right', connectionId: 'v2' };
	await room.parallel([
		['A', 'signal', { to: B, data: left }],
		['B', 'signal', { to: A, data: right }],
	], {
		A: [['signal', { from: B, client: b, data: right }]],
		B: [['signal', { from: A, client: a, data: left }]],
	});
	await room.finish();
});
