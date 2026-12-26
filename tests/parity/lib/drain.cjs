const { on, once } = require('node:events');
const { setImmediate } = require('node:timers/promises');
const { createLocalRoutes, linkWorkers } = require('../../../dist/localRelay');

async function waitForBinding(port, signal) {
	for await (const [update] of on(port, 'message', { signal })) {
		if ('binding' in update) return update.binding;
	}
	throw new Error('Worker link closed before the binding update');
}

/** Measure saturation, recovery and delivery through the compiled worker link. */
async function observeDrain({ ranges, bindB, frames }) {
	const links = linkWorkers(ranges.map(([minPort, maxPort]) => ({ minPort, maxPort })));
	try {
		const [sender, receiver] = links.map(createLocalRoutes);
		const outbound = links[0][0].port;
		const inbound = links[1][0].port;
		const signal = AbortSignal.timeout(3000);
		const [to, from] = bindB;
		const received = [];
		const advertised = waitForBinding(outbound, signal);
		const release = receiver.bind(to, from, (frame) => received.push([...frame]));
		await advertised;
		const send = (frame) => sender.send(from, to, Buffer.from(frame));
		const acknowledgement = once(outbound, 'message', { signal });
		let accepted = 0;
		for (const frame of frames.slice(0, -1)) if (send(frame)) accepted++;
		const last = frames.at(-1);
		const blockedAttempts = [send(last), send(last)];
		const [update] = await acknowledgement;
		const resumed = send(last);

		// The reverse binding follows the final batch on the same ordered port.
		await setImmediate();
		const barrier = waitForBinding(inbound, signal);
		sender.bind(from, to, () => { throw new Error('Unexpected reverse frame'); });
		await barrier;
		const removed = waitForBinding(outbound, signal);
		release();
		if (await removed !== null) throw new Error('Worker did not withdraw its binding');
		return {
			accepted, blockedAttempts, positiveAcknowledgement: update.acknowledged > 0,
			resumed, afterRelease: send(last), received,
		};
	} finally {
		for (const { port } of links.flat()) port.close();
	}
}

module.exports = { observeDrain };
