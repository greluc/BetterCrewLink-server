import { EventEmitter } from 'node:events';
import { mock } from 'node:test';
import { manageChannels } from '../../../dist/turnChannels.js';
import { lifetimeMs } from '../channel/timeline.mjs';
import { execute as datagram } from '../datagram/index.mjs';
export { cases } from './vectors.mjs';

export function vary({ operation, input }) {
	if (operation === 'lifecycle.fragment') input.frame.push(0);
	else input.change = input.change === 'beforeExpiry' ? 'atExpiry' : 'beforeExpiry';
}

const address = '127.0.0.1';
const peer = { address, port: 4702 };
const channel = 0x4001;
const permissionMs = 1000;

function bind(server, transport, allocation, number) {
	allocation.channelBindings[number] = peer;
	const message = {
		allocation,
		transport,
		getAttribute: (name) => (name === 'channel-number' ? number : undefined),
	};
	const reply = { addAttribute() {}, resolve() {} };
	server.emit('channel_bind', message, reply);
	reply.resolve();
}

function fixture(local) {
	const server = new EventEmitter();
	const relay = new EventEmitter();
	const socket = new EventEmitter();
	const events = [];
	relay.address = () => ({ address, port: 4703 });
	relay.on('message', (data) => events.push(['default', ...data]));
	socket.send = (frame, port, target, done) => {
		events.push([...frame]);
		done(null);
	};
	const transport = { socket, src: { address, port: 4701 }, get5Tuple: () => 'fixture' };
	const allocation = {
		sockets: [relay],
		channelBindings: {},
		permissions: { [address]: Date.now() + permissionMs },
	};
	server.allocations = { fixture: allocation };
	let current;
	const routes = {
		bind(to, from, deliver) {
			current = deliver;
			return () => {
				if (current === deliver) current = undefined;
			};
		},
	};
	manageChannels(server, local ? routes : undefined);
	const register = (number) => bind(server, transport, allocation, number);
	register(channel);
	function delivery() {
		if (!local) return () => relay.emit('message', Buffer.of(17, 0, 255), peer);
		// Keep the callback of an already queued delivery across a binding change.
		const deliver = current;
		return () => deliver(Buffer.of(64, 3, 0, 3, 17, 0, 255));
	}
	function observe(send) {
		send();
		return events.splice(0);
	}
	return { server, allocation, register, delivery, observe, close: () => relay.emit('close') };
}

function transition({ server, allocation, register }, change) {
	switch (change) {
		case 'beforeExpiry':
			return mock.timers.tick(permissionMs - 1);
		case 'atExpiry':
			return mock.timers.tick(permissionMs);
		case 'afterExpiry':
			return mock.timers.tick(permissionMs + 1);
		case 'release':
			delete server.allocations.fixture;
			return;
		case 'replace':
			server.allocations.fixture = { ...allocation };
			return;
		case 'unbind':
			delete allocation.channelBindings[channel];
			return;
		case 'rebind':
			mock.timers.tick(lifetimeMs);
			allocation.permissions[address] = Date.now() + permissionMs;
			register(channel + 1);
			return;
		default:
			throw new Error('Unsupported transition ' + change);
	}
}

function timeline(local, change) {
	const state = fixture(local);
	try {
		const queued = state.delivery();
		const before = state.observe(queued);
		transition(state, change);
		const after = state.observe(queued);
		const rebound = change === 'rebind' ? state.observe(state.delivery()) : [];
		return { before, after, rebound };
	} finally {
		state.close();
	}
}

export function execute({ operation, input }) {
	if (operation === 'lifecycle.fragment') {
		return datagram({
			operation: 'datagram.forward',
			input: { frame: input.frame, local: null, defaultHandler: true },
		});
	}
	if (operation !== 'lifecycle.local' && operation !== 'lifecycle.peer')
		throw new Error('Unsupported operation ' + operation);
	mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 });
	try {
		return timeline(operation === 'lifecycle.local', input.change);
	} finally {
		mock.timers.reset();
	}
}
