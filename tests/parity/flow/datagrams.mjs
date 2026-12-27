import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { endpoint, listen, routePeer } from '../../../dist/turnDatagrams.js';

const client = { address: '127.0.0.1', port: 37001, family: 'IPv4' };
const peer = { ...client, port: 37002 };
const channel = 0x4001;
const frame = Buffer.from([0x40, 1, 0, 2, 17, 18]);

function pending(index, log) {
	const listener = new EventEmitter();
	const socket = new EventEmitter();
	const allocation = {
		sockets: [socket], channelBindings: { [channel]: peer },
		permissions: { [peer.address]: Number.MAX_SAFE_INTEGER },
	};
	const debug = (...args) => log.push([index, ...args]);
	const server = { allocations: { fixture: allocation }, debug };
	const session = { key: 'fixture', allocation, channels: new Map([[endpoint(peer), channel]]) };
	const sessions = listen(server, listener);
	sessions.set(endpoint(client), session);
	routePeer(server, listener, client, session);
	let complete;
	const incoming = index === 0;
	const target = incoming ? listener : socket;
	target.send = (...args) => {
		assert.equal(complete, undefined);
		complete = args.pop();
		assert.deepEqual(args, incoming ? [frame, client.port, client.address] : [frame, 4, 2, peer.port, peer.address]);
	};
	if (incoming) socket.emit('message', frame.subarray(4), peer);
	else listener.emit('message', frame, client);
	assert.equal(typeof complete, 'function');
	return complete;
}

export function sendResults(_t, completions) {
	const log = [];
	const pendingSends = [pending(0, log), pending(1, log)];
	const before = log.slice();
	for (const [direction, message] of completions) {
		pendingSends[direction](message === null ? null : new Error(message));
	}
	return { before, after: log };
}
