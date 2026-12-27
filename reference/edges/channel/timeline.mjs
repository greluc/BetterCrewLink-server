import { EventEmitter } from 'node:events';
import { mock } from 'node:test';
import { manageChannels } from '../../../dist/turnChannels.js';

const address = '127.0.0.1';
const relayPort = 4100;
const channelA = 0x4001;
const channelB = 0x4002;
export const lifetimeMs = 600_000;

function fixture(local) {
	const server = new EventEmitter();
	const relay = new EventEmitter();
	relay.address = () => ({ address, port: relayPort });
	const transport = { socket: new EventEmitter(), src: { address, port: 4200 }, get5Tuple: () => 'local' };
	const allocation = {
		sockets: [relay],
		channelBindings: {
			[channelA]: { address, port: 4101 },
			[channelB]: { address, port: 4102 },
		},
	};
	const bound = [],
		released = [];
	manageChannels(
		server,
		local
			? {
					bind(to, from) {
						bound.push([to, from]);
						return () => released.push(from);
					},
				}
			: undefined
	);
	let accepted = 0;
	function bind(channel) {
		const message = {
			allocation,
			transport,
			getAttribute: (name) => (name === 'channel-number' ? channel : undefined),
		};
		const reply = {
			addAttribute() {},
			resolve() {
				accepted++;
			},
		};
		server.emit('channel_bind', message, reply);
		reply.resolve();
	}
	function snapshot() {
		return {
			accepted,
			bound,
			channels: Object.keys(allocation.channelBindings).map(Number),
			released: released.slice(),
		};
	}
	return { bind, close: () => relay.emit('close'), snapshot, released };
}

export function timeline({ renewMs, atMs, close, local = true }) {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const channel = fixture(local);
		channel.bind(channelA);
		channel.bind(channelB);
		if (renewMs !== null) {
			mock.timers.tick(renewMs);
			channel.bind(channelA);
		}
		mock.timers.tick(atMs - (renewMs ?? 0));
		if (close) channel.close();
		const result = channel.snapshot();
		mock.timers.tick(lifetimeMs);
		if (!close) channel.close();
		return { ...result, final: channel.released };
	} finally {
		mock.timers.reset();
	}
}
