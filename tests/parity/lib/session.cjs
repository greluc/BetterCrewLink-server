const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { setTimeout: delay } = require('node:timers/promises');

const responseDeadline = 5000;
const lateEventWindow = 100;
const defaults = { forceRelayOnly: false, iceServers: [] };

function ack(socket, name, ...args) {
	return new Promise((resolve, reject) => {
		socket.timeout(responseDeadline).emit(name, ...args, (error, ...values) => {
			if (error) reject(error);
			else resolve(values);
		});
	});
}

async function open(t, url, options = {}) {
	const socket = io(url, {
		transports: ['websocket'],
		forceNew: true,
		reconnection: false,
		timeout: responseDeadline,
		autoConnect: false,
		...options,
	});
	t.after(() => { socket.close(); });
	const events = [];
	socket.onAny((...args) => events.push(args));
	socket.on('disconnect', (reason) => events.push(['disconnect', reason]));
	let initialTransport;
	await new Promise((resolve, reject) => {
		socket.once('connect_error', reject);
		socket.once('connect', resolve);
		socket.connect();
		initialTransport = socket.io.engine.transport.name;
	});
	return { socket, events, initialTransport };
}

function request(url, headers) {
	return fetch(url, { headers, signal: AbortSignal.timeout(responseDeadline), redirect: 'error' });
}

async function get(url, path, headers) {
	const response = await request(url + path, headers);
	assert.equal(response.status, 200);
	return response.json();
}

// A reply on each ordered connection fences earlier events, including zero-recipient steps.
async function fence(socket) {
	assert.ok(socket.connected, 'unexpected socket closure');
	assert.deepStrictEqual(await ack(socket, 'join_lobby', -1), [1, 'Lobby not found :C']);
}

async function session(t, url, names, expectedConfig = defaults) {
	const peers = new Map();
	const ids = {};
	async function connect(name) {
		assert.ok(!peers.has(name), 'duplicate client role');
		const peer = await open(t, url);
		await fence(peer.socket);
		assert.deepStrictEqual(peer.events.splice(0), [['clientPeerConfig', expectedConfig]]);
		peers.set(name, peer);
		ids[name] = peer.socket.id;
	}
	for (const name of names) await connect(name);
	assert.equal(new Set(Object.values(ids)).size, names.length);

	function collect() {
		const deliveries = {};
		for (const [name, peer] of peers) {
			if (peer.events.length) deliveries[name] = peer.events.splice(0);
		}
		return deliveries;
	}

	async function sync() {
		await Promise.all([...peers.values()].map(({ socket }) => fence(socket)));
		return collect();
	}

	async function observe(name, args) {
		const { socket } = peers.get(name);
		socket.emit(...args);
		await fence(socket);
		return sync();
	}

	return {
		ids,
		observe,
		reconnect: connect,
		async disconnect(name, expected) {
			peers.get(name).socket.close();
			peers.delete(name);
			const deadline = AbortSignal.timeout(responseDeadline);
			while ((await get(url, '/health')).connectionCount !== peers.size) {
				await delay(10, undefined, { signal: deadline });
			}
			assert.deepStrictEqual(await sync(), expected);
		},
		async parallel(actions, expected) {
			const senders = actions.map(([name, ...args]) => {
				const { socket } = peers.get(name);
				socket.emit(...args);
				return socket;
			});
			await Promise.all(senders.map(fence));
			assert.deepStrictEqual(await sync(), expected);
		},
		async step(name, args, expected) {
			const actual = await observe(name, args);
			assert.deepStrictEqual(actual, expected);
		},
		async reply(name, event, ...args) {
			const result = await ack(peers.get(name).socket, event, ...args);
			assert.deepStrictEqual(await sync(), {});
			return result;
		},
		list: () => get(url, '/lobbies'),
		async counts(connections, lobbies) {
			const data = await get(url, '/health');
			assert.equal(data.connectionCount, connections);
			assert.equal(data.lobbiesCount, lobbies);
		},
		async finish() {
			await delay(lateEventWindow);
			assert.deepStrictEqual(await sync(), {});
		},
	};
}

module.exports = { session, open, ack, get, request, fence, responseDeadline, lateEventWindow };
