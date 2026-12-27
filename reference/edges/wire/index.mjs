import assert from 'node:assert/strict';
import { session, open, fence } from '../../../tests/parity/lib/session.cjs';
import { withServer } from '../fixture.mjs';
export { cases } from './vectors.mjs';

async function configuration(scope, url) {
	const { socket, events } = await open(scope, url);
	await fence(socket);
	return events.slice();
}

async function signal(scope, url, { actor = 'sender', target = 'receiver', sameRoom = true, update, data }) {
	const peers = await session(scope, url, ['sender', 'alternate', 'receiver', 'other', 'outside']);
	const code = 'RIVER1',
		adjacent = 'RIVER2';
	await peers.observe('receiver', ['join', sameRoom ? code : adjacent, 2, 22]);
	await peers.observe('other', ['join', code, 3, 33]);
	await peers.observe('outside', ['join', adjacent, 4, 44]);
	await peers.observe(actor, ['join', code, 1, 11]);
	if (update !== undefined) await peers.observe(actor, ['id', 1, update]);
	const events = await peers.observe(actor, ['signal', { to: peers.ids[target], data }]);
	await peers.finish();
	for (const messages of Object.values(events)) {
		for (const [name, payload] of messages) {
			assert.equal(name, 'signal');
			assert.equal(payload.from, peers.ids[actor]);
			payload.from = actor;
		}
	}
	return events;
}

export function execute({ operation, input }) {
	if (operation === 'wire.config') return withServer(input, configuration);
	if (operation !== 'wire.signal') throw new Error('Unsupported operation ' + operation);
	return withServer({ forceRelayOnly: false, iceServers: [] }, (scope, url) => signal(scope, url, input));
}
