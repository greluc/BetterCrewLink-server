const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const now = () => Number(process.hrtime.bigint() / 1000n);
function record(stage, data, info = {}) {
	assert.equal(data.toString('ascii', 0, 4), 'BCL!');
	return {
		stage,
		at: now(),
		id: data.readUInt32BE(4),
		size: data.length,
		hash: createHash('sha256').update(data).digest('hex'),
		...info,
	};
}
function channel(stage, frame, info = {}) {
	const size = frame.readUInt16BE(2);
	assert.ok(frame.length >= 4 + size && frame.length <= 7 + size);
	return record(stage, frame.subarray(4, size + 4), {
		...info,
		channel: frame.readUInt16BE(0),
		padding: frame.length - 4 - size,
	});
}
function unpack(stage, bytes) {
	const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const frames = [];
	let pos = 0;
	while (pos < b.length) {
		const key = b.readUInt32BE(pos),
			generation = b.readUInt32BE(pos + 4),
			length = b.readUInt16BE(pos + 8);
		pos += 10;
		frames.push(channel(stage, b.subarray(pos, pos + length), { key, generation }));
		pos += length;
	}
	assert.equal(pos, b.length);
	return frames;
}
module.exports = { record, channel, unpack, now };
