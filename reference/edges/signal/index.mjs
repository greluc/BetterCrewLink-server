import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { session, open, fence } from '../../../tests/parity/lib/session.cjs';
export { cases } from './vectors.mjs';
export function vary({ operation, input }) {
	if (operation === 'voice.config') input.relay = !input.relay;
	else if (operation === 'voice.identity') input.clientId = Number.isInteger(input.clientId) ? null : 11;
	else if (operation === 'voice.publication') input.claim = !input.claim;
	else if (input.data === null) input.data = { type: 'answer', sdp: 'sample' };
	else if (input.destination === 'peer') input.joined = !input.joined;
	else if (!Object.hasOwn(input.data, 'overlayState')) input.data.overlayState = { phase: 'waiting' };
	else input.present = !input.present;
}

const code = 'VOICE1';
const display = 'VIEW12345';
async function deliver(room, server, { joined, destination, data, present, previous }) {
	const peer = destination === 'peer';
	await room.observe('receiver', ['join', peer || !present ? code : display, 2, 22]);
	if (previous) await room.observe('sender', ['join', previous, 1, 11]);
	if (joined) await room.observe('sender', ['join', code, 1, 11]);
	const to = peer ? room.ids.receiver : display;
	const events = await room.observe('sender', ['signal', { to, data }]);
	for (const rows of Object.values(events)) {
		for (const [event, payload] of rows) {
			assert.equal(event, 'signal');
			assert.equal(payload.from, room.ids.sender);
			payload.from = 'sender';
		}
	}
	return { events, lobbies: server.lobbyCount };
}

async function publish(room, server, { host, claim, listing }) {
	await room.step('watcher', ['lobbybrowser', true], { watcher: [['new_lobbies', []]] });
	await room.observe('sender', ['join', code, 1, 11, host]);
	await room.observe('receiver', ['join', code, 2, 22]);
	const start = Date.now();
	const events = await room.observe('sender', ['lobby', code, listing]);
	const [entry] = server.directory.list();
	assert.ok(Number.isSafeInteger(entry.stateTime) && entry.stateTime >= start && entry.stateTime <= Date.now());
	const normalize = (value) => {
		assert.equal(value.stateTime, entry.stateTime);
		return { ...value, stateTime: 'published' };
	};
	for (const [event, value] of events.watcher) {
		assert.equal(event, 'update_lobby');
		Object.assign(value, normalize(value));
	}
	const after = claim ? await room.observe('receiver', ['setHost', code, 22]) : {};
	return { events, after, listings: server.directory.list().map(normalize) };
}

async function identify(scope, url, server, { event, clientId }) {
	const { socket, events } = await open(scope, url);
	await fence(socket);
	events.length = 0;
	socket.emit('join', code, 1, event === 'join' ? clientId : 11);
	if (event === 'id') socket.emit('id', 1, clientId);
	try {
		await fence(socket);
	} catch (error) {
		if (socket.connected || events.at(-1)?.[0] !== 'disconnect') throw error;
	}
	return { connected: socket.connected, lobbies: server.lobbyCount, events: events.slice() };
}

export async function execute({ operation, input }) {
	const { createSignalingServer } = await import('../../../dist/signaling.js');
	const http = createServer();
	const leases = { acquired: 0, released: 0 };
	const relay = input.relay
		? {
				acquire() {
					leases.acquired++;
					return {
						server: { urls: 'turn:relay.invalid:3478' },
						release() {
							leases.released++;
						},
					};
				},
			}
		: undefined;
	const server = createSignalingServer(http, { forceRelayOnly: false, iceServers: [] }, relay);
	const cleanup = [];
	try {
		http.listen(0, '127.0.0.1');
		await once(http, 'listening');
		const url = 'http://127.0.0.1:' + http.address().port;
		const scope = { after: (fn) => cleanup.push(fn) };
		if (operation === 'voice.identity') return await identify(scope, url, server, input);
		if (operation === 'voice.config') {
			const { socket, events } = await open(scope, url);
			await fence(socket);
			assert.equal(events.length, 1);
			assert.equal(events[0][0], 'clientPeerConfig');
			const remote = server.io.sockets.sockets.get(socket.id);
			const ended = once(remote, 'disconnect', { signal: AbortSignal.timeout(5000) });
			socket.close();
			await ended;
			return { config: events[0][1], ...leases };
		}
		const room = await session(scope, url, ['sender', 'receiver', 'watcher']);
		if (operation === 'voice.delivery') return await deliver(room, server, input);
		if (operation === 'voice.publication') return await publish(room, server, input);
		throw new Error(operation);
	} finally {
		for (const close of cleanup) close();
		await server.io.close();
	}
}
