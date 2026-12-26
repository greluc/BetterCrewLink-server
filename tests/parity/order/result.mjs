import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const sizes = [[48, 4082], [48, 4083], [4082, 4083], [4083, 48], [4083, 4097]];
export const rounds = 12;
export const receiver = 0x4001;

/** Compare each frame by identity while retaining arrival order for the ordering verdict. */
export function assess(sent, received) {
	assert.equal(received.length, sent.length);
	const pending = new Map(sent.map(frame => [frame.id, frame]));
	assert.equal(pending.size, sent.length);
	for (const frame of received) {
		assert.deepEqual(frame, pending.get(frame.id));
		assert.ok(pending.delete(frame.id));
	}
	return received.every((frame, i) => frame.id === sent[i].id);
}

function expected(id, bytes) {
	const payload = Buffer.alloc(bytes, id % 251);
	payload.write('BCL!');
	payload.writeUInt32BE(id, 4);
	return { id, bytes, digest: createHash('sha256').update(payload).digest('hex'), channel: receiver };
}

/** Return the indices of inverted pairs for each worker count. */
export function review(samples) {
	assert.deepEqual(samples.map(row => row.listeners.length), [1, 2]);
	return samples.map(({ listeners, slots, arrivals }) => {
		assert.equal(slots.length, 2);
		const ports = [...listeners, ...slots];
		assert.equal(new Set(ports).size, ports.length);
		assert.ok(ports.every(port => Number.isInteger(port) && port > 0 && port < 65536));
		assert.equal(arrivals.length, rounds * sizes.length);
		const inverted = [];
		for (const [index, frames] of arrivals.entries()) {
			const sent = sizes[index % sizes.length].map((bytes, offset) => expected(2 * index + offset + 1, bytes));
			if (!assess(sent, frames)) inverted.push(index);
		}
		return inverted;
	});
}
