const assert = require('node:assert/strict');
const { createHash, createHmac, randomBytes } = require('node:crypto');

const headerSize = 20;
const attributeHeader = 4;
const cookie = 0x2112a442;
const loopback = 0x7f000001;
const type = {
	username: 0x0006, integrity: 0x0008, error: 0x0009, channel: 0x000c, lifetime: 0x000d,
	peer: 0x0012, realm: 0x0014, nonce: 0x0015, relayed: 0x0016, transport: 0x0019,
};

function word(value) {
	const bytes = Buffer.alloc(4);
	bytes.writeUInt32BE(value);
	return bytes;
}

function pair(high, low) {
	const bytes = Buffer.alloc(4);
	bytes.writeUInt16BE(high);
	bytes.writeUInt16BE(low, 2);
	return bytes;
}

function address(port) {
	return Buffer.concat([pair(1, port ^ (cookie >>> 16)), word(loopback ^ cookie)]);
}

function padded(size) {
	return Math.ceil(size / 4) * 4;
}

function tlv(kind, data) {
	return Buffer.concat([pair(kind, data.length), data, Buffer.alloc(padded(data.length) - data.length)]);
}

function request(method, values, challenge) {
	const id = randomBytes(12);
	const fields = values.map(([kind, data]) => tlv(kind, data));
	if (challenge) {
		fields.push(tlv(type.username, Buffer.from('fixture')), tlv(type.realm, challenge.get(type.realm)),
			tlv(type.nonce, challenge.get(type.nonce)));
	}
	const body = Buffer.concat(fields);
	// RFC 8489 §14.5 includes the integrity attribute in the length but excludes it from the MAC input.
	const length = body.length + (challenge ? attributeHeader + 20 : 0);
	const message = Buffer.concat([pair(method, length), word(cookie), id, body]);
	if (!challenge) return message;
	const key = createHash('md5').update('fixture:crewlink:synthetic').digest();
	const tag = createHmac('sha1', key).update(message).digest();
	return Buffer.concat([message, tlv(type.integrity, tag)]);
}

function response(bytes, sent, expectedError) {
	assert.equal(bytes.readUInt16BE(0), sent.readUInt16BE(0) | (expectedError ? 0x110 : 0x100));
	assert.equal(bytes.readUInt16BE(2), bytes.length - headerSize);
	assert.deepStrictEqual(bytes.subarray(4, headerSize), sent.subarray(4, headerSize));
	const values = new Map();
	for (let offset = headerSize; offset < bytes.length;) {
		const kind = bytes.readUInt16BE(offset);
		const size = bytes.readUInt16BE(offset + 2);
		offset += attributeHeader;
		assert.ok(offset + padded(size) <= bytes.length);
		values.set(kind, bytes.subarray(offset, offset + size));
		offset += padded(size);
	}
	if (expectedError) {
		const error = values.get(type.error);
		assert.equal(error[2] * 100 + error[3], expectedError);
	}
	return values;
}

function relayedPort(attributes) {
	const relay = attributes.get(type.relayed);
	const port = relay.readUInt16BE(2) ^ (cookie >>> 16);
	assert.deepStrictEqual(relay, address(port));
	return port;
}

module.exports = { request, response, type, word, pair, address, relayedPort };
