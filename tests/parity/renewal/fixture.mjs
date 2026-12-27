import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mock } from 'node:test';

const address = '127.0.0.1';
const clients = [4801, 4802];
const relays = [4901, 4902];
const channels = [0x4001, 0x4002];

function request(server, name, message, attributes) {
	const values = new Map();
	let replies = 0;
	const reply = {
		addAttribute(key, value) {
			values.set(key, value);
		},
		resolve() {
			replies++;
		},
		reject(code, reason) {
			assert.fail(code + ' ' + reason);
		},
	};
	server.emit(name, { ...message, getAttribute: (key) => attributes[key] }, reply);
	assert.equal(replies, 1);
	return values;
}
function client(server, index, seconds, deliveries, Allocation) {
	const src = { family: 'IPv4', address, port: clients[index] };
	const socket = new EventEmitter();
	socket.send = (frame, target, host, done) => {
		assert.equal(host, address);
		deliveries.push({ target, frame: [...frame] });
		done(null);
	};
	const relay = new EventEmitter();
	relay.address = () => ({ address, port: relays[index] });
	relay.close = () => relay.emit('close');
	relay.send = () => assert.fail('Expected local delivery');
	const transport = { src, socket, get5Tuple: () => String(src.port), revert: () => ({}) };
	const message = { server, transport, debug: server.debug };
	const allocation = new Allocation(message, [relay], seconds);
	return { ...message, allocation };
}
function bind(server, endpoints, Address) {
	for (const [index, client] of endpoints.entries()) {
		request(server, 'channel_bind', client, {
			'channel-number': channels[index],
			'xor-peer-address': new Address(address, relays[1 - index]),
		});
	}
}
function send({ transport }, index, bytes) {
	const header = Buffer.alloc(4);
	header.writeUInt16BE(channels[index], 0);
	header.writeUInt16BE(bytes.length, 2);
	transport.socket.emit('message', Buffer.concat([header, Buffer.from(bytes)]), transport.src);
}
function series({ initialSeconds, at, renew, payloads }, api) {
	const server = new EventEmitter();
	server.allocations = {};
	server.defaultAllocatetLifetime = initialSeconds;
	server.maxAllocateLifetime = 600;
	server.debug = (level) => assert.equal(level, 'TRACE');
	server.on('allocate', () => assert.fail('Fixtures are already allocated'));
	new api.Refresh(server);
	new api.ChannelBind(server);
	api.manageAllocations(server, api.createLocalRoutes([]));
	const deliveries = [],
		replies = [],
		steps = [];
	const endpoints = clients.map((_, i) => client(server, i, initialSeconds, deliveries, api.Allocation));
	try {
		bind(server, endpoints, api.Address);
		const schedule = new Map(renew);
		for (const [i, time] of at.entries()) {
			mock.timers.tick(time - Date.now());
			if (schedule.has(time)) {
				for (const endpoint of endpoints) {
					const result = request(server, 'refresh', endpoint, { lifetime: schedule.get(time) });
					replies.push([Date.now(), endpoint.transport.src.port, result.get('lifetime')]);
				}
			}
			for (const [index, endpoint] of endpoints.entries()) send(endpoint, index, payloads[i][index]);
			steps.push({
				time: Date.now(),
				expiry: endpoints.map((e) => e.allocation.timeToExpiry),
				active: endpoints.map((e) => server.allocations[e.transport.get5Tuple()] === e.allocation),
				deliveries: deliveries.splice(0),
			});
		}
		return { steps, replies };
	} finally {
		for (const key of Object.keys(server.allocations)) delete server.allocations[key];
	}
}
export function observe(input, api) {
	mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 });
	try {
		return series(input, api);
	} finally {
		mock.timers.reset();
	}
}
