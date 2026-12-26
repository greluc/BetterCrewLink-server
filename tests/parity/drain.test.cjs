const assert = require('node:assert/strict');
const { test } = require('node:test');
const { observeDrain } = require('./lib/drain.cjs');

const capacity = 512;

test('S10-DRAIN-01 deliver every accepted frame in order after the worker link resumes', { timeout: 5000 }, async () => {
	const frames = Array.from({ length: capacity + 1 }, (_, index) => {
		const frame = Buffer.from([64, 0, 0, 1, 0]);
		frame.writeUInt8(1 + (index >>> 8), 1);
		frame.writeUInt8(index & 255, 4);
		return [...frame];
	});
	const expected = structuredClone(frames);
	const actual = await observeDrain({
		ranges: [[4000, 4009], [4010, 4019]],
		bindB: [4010, 4001],
		frames,
	});
	assert.equal(actual.accepted, capacity);
	assert.deepEqual(actual.blockedAttempts, [false, false]);
	assert.equal(actual.positiveAcknowledgement, true);
	assert.equal(actual.resumed, true);
	assert.equal(actual.afterRelease, false);
	assert.deepEqual(actual.received, expected);
});
