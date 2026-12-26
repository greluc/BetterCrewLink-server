const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createLocalRoutes } = require('../../dist/localRelay');
const { manageAllocations } = require('../../dist/turnAllocations');
const { manageChannels } = require('../../dist/turnChannels');

test('S08-RESERVE-01 only an alternate allocator exercises downstream discard and permits a retry', (t) => {
	assert.equal(require('node-turn/package.json').version, '0.0.6');
	const path = require.resolve('node-turn/lib/methods/allocate');
	const allocator = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
	assert.equal(createHash('sha256').update(allocator).digest('hex'),
		'4e4e976d1e33239e946bd629d67bb3c892993dfe4d27905b5ea1748286490d69');
	const calls = Array.from(allocator.matchAll(/\breply\.(\w+)\(/g), match => match[1]);
	assert.deepStrictEqual([...new Set(calls)].sort(), ['addAttribute', 'reject', 'resolve']);

	const server = Object.assign(new EventEmitter(), { allocations: {} });
	const requests = [];
	server.on('allocate', (_message, reply) => requests.push(reply));
	manageAllocations(server);
	function submit() {
		const reply = { addAttribute: t.mock.fn(), resolve: t.mock.fn(), reject: assert.fail, discard: t.mock.fn() };
		server.emit('allocate', { transport: { get5Tuple: () => 'fixture' } }, reply);
		return reply;
	}
	const first = submit();
	const duplicate = submit();
	assert.equal(requests.length, 1);
	assert.equal(duplicate.discard.mock.callCount(), 1);
	assert.equal(first.discard.mock.callCount(), 0);
	requests[0].discard();
	assert.equal(first.discard.mock.callCount(), 1);
	const retry = submit();
	assert.equal(requests.length, 2);
	requests[1].resolve();
	assert.equal(retry.resolve.mock.callCount(), 1);
	assert.equal(retry.discard.mock.callCount(), 0);
});

const channel = 0x4001;
const client = { address: '127.0.0.1', port: 37001, family: 'IPv4' };
const peer = { address: '127.0.0.1', port: 37002, family: 'IPv4' };
const relay = { address: '127.0.0.1', port: 37003 };
const frame = Buffer.from([0x40, 1, 0, 2, 17, 18]);

function bind(t, routes) {
	const listener = Object.assign(new EventEmitter(), { send: t.mock.fn() });
	const socket = Object.assign(new EventEmitter(), { send: t.mock.fn(), address: () => relay });
	const allocation = {
		sockets: [socket], channelBindings: { [channel]: peer },
		permissions: { [peer.address]: Number.MAX_SAFE_INTEGER },
	};
	const debug = t.mock.fn();
	const server = Object.assign(new EventEmitter(), { debug, allocations: { fixture: allocation } });
	manageChannels(server, routes);
	t.after(() => socket.emit('close'));
	const reply = { addAttribute: t.mock.fn(), resolve: t.mock.fn() };
	server.emit('channel_bind', {
		allocation, transport: { socket: listener, src: client, get5Tuple: () => 'fixture' },
		getAttribute: name => name === 'channel-number' ? channel : undefined,
	}, reply);
	reply.resolve();
	return { listener, socket, debug };
}

function checkSend({ send }, action, expected, message, debug) {
	const before = debug.mock.callCount();
	for (const error of [new Error(message), null]) {
		const count = send.mock.callCount();
		action();
		assert.equal(send.mock.callCount(), count + 1);
		const args = send.mock.calls[count].arguments;
		assert.deepStrictEqual(args.slice(0, -1), expected);
		args.at(-1)(error);
		assert.equal(debug.mock.callCount(), before + 1);
		assert.deepStrictEqual(debug.mock.calls[before].arguments, ['ERROR', message]);
	}
}

test('S09-SEND-01 each UDP direction reports its own send error once and forwards the next frame', (t) => {
	const { listener, socket, debug } = bind(t);
	checkSend(socket, () => listener.emit('message', Buffer.from(frame), client),
		[frame, 4, 2, peer.port, peer.address], 'outbound unavailable', debug);
	checkSend(listener, () => socket.emit('message', Buffer.from([17, 18]), peer),
		[frame, client.port, client.address], 'inbound unavailable', debug);
});

test('S10-SEND-01 local delivery reports send failure once and preserves the next rewritten channel', (t) => {
	const routes = createLocalRoutes([]);
	const { listener, socket, debug } = bind(t, routes);
	const deliver = () => routes.send(peer.port, relay.port, Buffer.from([0x40, 2, 0, 2, 17, 18]));
	checkSend(listener, () => assert.equal(deliver(), true),
		[frame, client.port, client.address], 'local delivery unavailable', debug);
	socket.emit('close');
	assert.equal(deliver(), false);
	assert.equal(listener.send.mock.callCount(), 2);
	assert.equal(debug.mock.callCount(), 1);
});
