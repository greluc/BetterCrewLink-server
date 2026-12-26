const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { once } = require('node:events');
const { bind } = require('./relay.cjs');
const { loopback } = require('./server.cjs');
const { request, response, type, word, pair, address, relayedPort } = require('./stun.cjs');

const allocate = 0x0003;
const refresh = 0x0004;
const channelBind = 0x0009;
const udp = [[type.transport, Buffer.from([17, 0, 0, 0])]];
const timeoutMs = 3000;

const lateWindowMs = 100;

async function observe(socket, action, count) {
	const packets = [];
	const record = (bytes) => packets.push(bytes);
	socket.on('message', record);
	try {
		action();
		const signal = AbortSignal.timeout(timeoutMs);
		while (packets.length < count) await once(socket, 'message', { signal });
		await delay(lateWindowMs);
		return packets;
	} finally {
		socket.off('message', record);
	}
}

async function endpoint(t, port) {
	const socket = await bind(t);
	socket.connect(port, loopback);
	await once(socket, 'connect');

	async function exchange(message, expectedError) {
		const received = once(socket, 'message', { signal: AbortSignal.timeout(timeoutMs) });
		socket.send(message);
		return response((await received)[0], message, expectedError);
	}

	const challenge = await exchange(request(allocate, udp), 401);
	assert.equal(challenge.get(type.realm).toString(), 'crewlink');
	const allocation = () => request(allocate, udp, challenge);
	let sent;

	function allocationResult(reply) {
		return { port: relayedPort(reply), lifetime: reply.get(type.lifetime).readUInt32BE() };
	}

	async function result() {
		return allocationResult(await exchange(sent));
	}

	return {
		allocate() {
			sent = allocation();
			return result();
		},
		repeat: result,
		async overlapping() {
			sent = allocation();
			const responses = await observe(socket, () => {
				socket.send(sent);
				socket.send(sent);
			}, 1);
			assert.ok(responses.length === 1 || responses.length === 2);
			return responses.map((bytes) => allocationResult(response(bytes, sent)));
		},
		channel(number, peerPort, error) {
			const binding = [[type.channel, pair(number, 0)], [type.peer, address(peerPort)]];
			return exchange(request(channelBind, binding, challenge), error);
		},
		send(channel, payload, padding = 0) {
			const header = pair(channel, payload.length);
			socket.send(Buffer.concat([header, payload, Buffer.alloc(padding)]));
		},
		async receive(send, count) {
			const frames = await observe(socket, send, count);
			return frames.map((frame) => {
				assert.equal(frame.length, frame.readUInt16BE(2) + 4);
				return { channel: frame.readUInt16BE(), payload: frame.subarray(4) };
			});
		},
		rejectAllocation: (error) => exchange(allocation(), error),
		async refresh(lifetime) {
			const renewed = await exchange(request(refresh, [[type.lifetime, word(lifetime)]], challenge));
			return renewed.get(type.lifetime).readUInt32BE();
		},
	};
}

module.exports = { endpoint, observe };
