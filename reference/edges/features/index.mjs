import assert from 'node:assert/strict';
import { open, ack, session } from '../../../tests/parity/lib/session.cjs';
import { withServer } from '../fixture.mjs';
export { cases } from './vectors.mjs';

async function probe(scope, url, server, { capabilitiesOnly, consume }) {
	const { socket, events } = await open(scope, url, { auth: { capabilitiesOnly } });
	const remote = server.io.sockets.sockets.get(socket.id);
	// A probe connection has no directory handler to use as an ordered fence.
	remote.once('testBarrier', (reply) => reply());
	const replies = [];
	if (consume) socket.emit('voice_capabilities');
	for (let i = 0; i < 2; i++) socket.emit('voice_capabilities', (value) => replies.push(value));
	assert.deepEqual(await ack(socket, 'testBarrier'), []);
	return { events: events.slice(), replies };
}

async function gameinfo(scope, url, server, { version }) {
	const room = await session(scope, url, ['sender', 'receiver']);
	await room.observe('sender', ['join', 'LOBBY', 1, 11]);
	await room.observe('receiver', ['join', 'LOBBY', 2, 22]);
	const received = [];
	const source = server.io.sockets.sockets.get(room.ids.sender);
	source.onAny((event, value) => {
		if (event === 'gameinfo') received.push(value);
	});
	const delivery = await room.observe('sender', ['gameinfo', { broadcastVersion: version }]);
	assert.deepEqual(received, [{ broadcastVersion: version }]);
	const activity = await room.observe('sender', ['VAD', true]);
	const message = activity.receiver[0][1];
	assert.equal(message.socketId, room.ids.sender);
	message.socketId = 'sender';
	await room.finish();
	return { delivery, rooms: server.lobbyCount, activity };
}

export function execute({ operation, input }) {
	const run = operation === 'features.probe' ? probe : gameinfo;
	assert.ok(['features.probe', 'features.gameinfo'].includes(operation));
	return withServer({ forceRelayOnly: false, iceServers: [] }, (scope, url, server) => run(scope, url, server, input));
}
