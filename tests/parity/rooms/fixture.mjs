import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const timeout = 5000;
const fence = 'rooms:flush';
const wait = (emitter, event) => once(emitter, event, { signal: AbortSignal.timeout(timeout) });
export async function setup(config) {
	const server = createRequire(resolve('package.json'));

	const { io } = server('socket.io-client');
	const { createSignalingServer } = server('./dist/signaling.js');
	const { parsePeerConfig } = server('./dist/peerConfig.js');
	const http = createServer();
	const service = createSignalingServer(http, parsePeerConfig(JSON.stringify(config)));
	const clients = new Map(),
		names = new Map(),
		events = [],
		configurations = [];
	const inbound = new Map();
	service.io.on('connection', (socket) => {
		const received = [];
		inbound.set(socket.id, received);
		socket.onAny((event, ...args) => {
			if (event !== fence) received.push([event, ...args]);
		});
		socket.on(fence, (reply) => reply());
	});
	http.listen(0, '127.0.0.1');
	await wait(http, 'listening');
	const url = 'http://127.0.0.1:' + http.address().port;
	const flush = (client) => client.timeout(timeout).emitWithAck(fence);
	const id = (alias) => clients.get(alias).id;
	const name = (key) => names.get(key) ?? key;
	function label(value) {
		if (typeof value === 'string') return name(value);
		if (Array.isArray(value)) return value.map(label);
		if (value && typeof value === 'object')
			return Object.fromEntries(Object.entries(value).map(([k, v]) => [name(k), label(v)]));
		return value;
	}
	let rosterFor;
	async function connect(alias) {
		const socket = io(url, {
			forceNew: true,
			reconnection: false,
			transports: ['websocket'],
			autoConnect: false,
			timeout,
		});
		clients.set(alias, socket);
		socket.onAny((event, ...args) => {
			if (event === 'clientPeerConfig') configurations.push([alias, ...args]);
			else if ((event === 'setClients' && alias !== rosterFor) || event === 'join') return;
			else events.push([alias, event, ...args]);
		});
		const ready = wait(socket, 'connect');
		socket.connect();
		await ready;
		assert.ok(socket.id && !names.has(socket.id));
		names.set(socket.id, alias);
		await flush(socket);
	}
	async function send(alias, ...args) {
		const socket = clients.get(alias);
		socket.emit(...args);
		await flush(socket);
		assert.deepEqual(inbound.get(socket.id).splice(0), [args]);
	}
	async function disconnect(alias) {
		const peer = service.io.sockets.sockets.get(id(alias));
		const disconnected = wait(peer, 'disconnect');
		clients.get(alias).disconnect();
		clients.delete(alias);
		await disconnected;
	}
	async function capture() {
		await Promise.all([...clients.values()].map(flush));
		return label(events.splice(0)).sort(([a], [b]) => a.localeCompare(b));
	}
	const listings = () =>
		service.directory
			.list()
			.map((row) => row.host)
			.sort();
	const sizes = () => ['ALPHA', 'BRAVO'].map((room) => service.io.sockets.adapter.rooms.get('voice:' + room)?.size);
	async function finish() {
		for (const alias of [...clients.keys()]) await disconnect(alias);
		return [service.io.sockets.sockets.size, service.lobbyCount, listings().length];
	}
	async function close() {
		for (const socket of clients.values()) socket.disconnect();
		await service.io.close();
	}
	return {
		id,
		connect,
		disconnect,
		send,
		capture,
		configurations,
		listings,
		sizes,
		finish,
		close,
		watch: (alias) => {
			rosterFor = alias;
		},
	};
}
