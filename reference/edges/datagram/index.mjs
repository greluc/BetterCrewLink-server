import { EventEmitter } from 'node:events';
import { listen, routePeer } from '../../../dist/turnDatagrams.js';
export { cases } from './vectors.mjs';
export function vary({ operation, input }) {
	switch (operation) {
		case 'datagram.forward':
			if (input.local === null) input.fail = !input.fail;
			else input.local = !input.local;
			break;
		case 'datagram.receive':
			if (input.bound) input.fail = !input.fail;
			else input.defaultHandler = !input.defaultHandler;
			break;
		case 'datagram.control':
			input.defaultHandler = !input.defaultHandler;
			break;
		default:
			throw new Error('Unsupported operation ' + operation);
	}
}

const clientPort = 4701;
const peerPort = 4702;
const relayPort = 4703;
const channel = 0x4001;
const addresses = {
	IPv4: { address: '127.0.0.1', wire: '127.0.0.1' },
	IPv6: { address: '0:0:0:0:0:0:0:1', wire: '::1' },
};

function dispatch(socket, input, port, bytes, install) {
	const family = input.ipv6 ? 'IPv6' : 'IPv4';
	const events = [];
	if (input.defaultHandler)
		socket.on('message', (data, from) => events.push(['default', from.address, from.port, [...data]]));
	const { address, wire } = addresses[family];
	const sent = (data, port, address, done) => {
		events.push(['send', address, port, [...data]]);
		done(input.fail ? new Error('Send failed') : null);
	};
	install({ address, sent, events });
	socket.emit('message', Buffer.from(bytes), { address: wire, port, family, size: bytes.length });
	return { events, handlers: socket.listenerCount('message') };
}

function context(address, events, relay) {
	const peer = { address, port: peerPort };
	const allocation = {
		sockets: [relay],
		channelBindings: { [channel]: peer },
		permissions: { [address]: Number.MAX_SAFE_INTEGER },
	};
	const session = { key: 'fixture', allocation, channels: new Map(), relay: { address, port: relayPort } };
	const server = {
		allocations: { fixture: allocation },
		debug: (level, message) => events.push(['debug', level, message]),
	};
	return { server, session };
}

function forward(input) {
	const listener = new EventEmitter();
	return dispatch(listener, input, clientPort, input.frame, ({ address, sent, events }) => {
		const relay = {
			send: (frame, offset, length, port, target, done) =>
				sent(frame.subarray(offset, offset + length), port, target, done),
		};
		const { server, session } = context(address, events, relay);
		const routes =
			input.local === null
				? undefined
				: {
						send: (from, to, data) => {
							events.push(['local', from, to, [...data]]);
							return input.local;
						},
					};
		const sessions = listen(server, listener, routes);
		sessions.set(address + ':' + clientPort, session);
	});
}

function receive(input) {
	const relay = new EventEmitter();
	return dispatch(relay, input, peerPort, input.payload, ({ address, sent, events }) => {
		const { server, session } = context(address, events, relay);
		if (input.bound) session.channels.set(address + ':' + peerPort, channel);
		routePeer(server, { send: sent }, { address, port: clientPort }, session);
	});
}

function control(input) {
	const listener = new EventEmitter();
	return dispatch(listener, input, clientPort, input.frame, () => listen({}, listener));
}

const actions = new Map([
	['datagram.forward', forward],
	['datagram.receive', receive],
	['datagram.control', control],
]);
export function execute({ operation, input }) {
	const action = actions.get(operation);
	if (!action) throw new Error('Unsupported operation ' + operation);
	return action(input);
}
