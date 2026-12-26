const { parentPort, workerData } = require('node:worker_threads');
const { Socket } = require('node:dgram');
const assert = require('node:assert/strict');
const { record, channel, unpack, now } = require('./frames.cjs');
const { minPort, listeningPort, links } = workerData;
const [{ port }] = links;
const post = port.postMessage.bind(port);
const report = (e) => parentPort.postMessage({ at: now(), ...e });
const delayed = [];
let hold = null;
function note(message, way) {
	if (message instanceof Uint8Array) {
		for (const entry of unpack('port' + way, message)) report(entry);
	} else if ('acknowledged' in message) {
		report({ stage: 'ack' + way, count: message.acknowledged });
	} else report({ stage: 'binding' + way, key: message.key, binding: message.binding });
}
port.on('message', (message) => note(message, 'In'));
port.postMessage = (message, transfer) => {
	note(message, 'Out');
	if ((hold === 'ack' && 'acknowledged' in message) || (hold === 'data' && message instanceof Uint8Array)) {
		delayed.push(structuredClone(message, { transfer: transfer ?? [] }));
		report({ stage: 'held', kind: hold });
		return;
	}
	return post(message, transfer);
};
parentPort.on('message', (kind) => {
	hold = kind;
	if (!hold) for (const msg of delayed.splice(0)) post(msg, msg instanceof Uint8Array ? [msg.buffer] : []);
	report({ stage: 'gate', kind });
});
const emit = Socket.prototype.emit;
Socket.prototype.emit = function (kind, ...args) {
	if (kind === 'message') {
		const [data, from] = args;
		const local = this.address();
		assert.equal(from.address, '127.0.0.1');
		if (local.port === minPort) report(record('udpIn', data, { from: from.port, to: local.port }));
		if (local.port === listeningPort && (data[0] & 192) === 64) report(channel('input', data));
	}
	return emit.call(this, kind, ...args);
};
const send = Socket.prototype.send;
Socket.prototype.send = function (data, ...args) {
	const local = this.address();
	if (local.port === minPort) {
		const [offset, length, to, address] = args;
		assert.equal(address, '127.0.0.1');
		report(record('udpOut', data.subarray(offset, offset + length), { from: minPort, to }));
	}
	if (local.port === listeningPort && Buffer.isBuffer(data) && (data[0] & 192) === 64) report(channel('output', data));
	return send.call(this, data, ...args);
};
const getSize = Socket.prototype.getRecvBufferSize;
Socket.prototype.getRecvBufferSize = function () {
	const before = getSize.call(this);
	if (this.address().port === listeningPort) {
		queueMicrotask(() => report({ stage: 'buffer', listener: listeningPort, before, after: getSize.call(this) }));
	}
	return before;
};
