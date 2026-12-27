import assert from 'node:assert/strict';
import { session } from '../../../tests/parity/lib/session.cjs';
import { withServer } from '../fixture.mjs';
export { cases } from './vectors.mjs';

const active = 'ACTIVE';
const remote = 'REMOTE';
const guestJoin = ['join', active, 2, 22];

function identify(events, ids) {
	const roles = new Map(Object.entries(ids).map(([role, id]) => [id, role]));
	function roleOf(id) {
		assert.ok(roles.has(id), 'Unknown socket in room delivery');
		return roles.get(id);
	}
	for (const rows of Object.values(events)) {
		for (const row of rows) {
			switch (row[0]) {
				case 'join':
				case 'setClient':
					row[1] = roleOf(row[1]);
					break;
				case 'setClients':
					row[1] = Object.fromEntries(Object.entries(row[1]).map(([id, client]) => [roleOf(id), client]));
					break;
				case 'VAD':
					row[1].socketId = roleOf(row[1].socketId);
					break;
			}
		}
	}
	return events;
}

async function directory(room, operation, input) {
	await room.step('remote', ['lobbybrowser', true], { remote: [['new_lobbies', []]] });
	const start = Date.now();
	const publication = await room.observe('host', ['lobby', active, input.listing]);
	const time = publication.remote[0][1].stateTime;
	assert.ok(Number.isSafeInteger(time) && time >= start && time <= Date.now());
	function mark(entry) {
		assert.equal(entry.stateTime, time);
		entry.stateTime = 'published';
	}
	if (operation === 'room.lookup') {
		const reply = await room.reply('remote', 'join_lobby', input.id);
		if (reply[0] === 0) mark(reply[3]);
		return reply;
	}
	if (operation === 'room.claim') return room.observe('guest', ['setHost', input.target, 22]);
	if (operation !== 'room.publish') throw new Error('Unsupported directory operation ' + operation);
	const events = await room.observe('host', ['lobby', active, { ...input.listing, isPublic: input.isPublic }]);
	for (const [name, entry] of events.remote ?? []) if (name === 'update_lobby') mark(entry);
	return events;
}

async function observe(room, operation, input) {
	await room.observe('host', ['join', active, 1, 11, true]);
	await room.observe('remote', ['join', remote, 3, 33, true]);
	if (operation === 'room.join') {
		if (input.mateRoom) await room.observe('mate', ['join', input.mateRoom, 4, 44]);
		if (input.repeat) await room.observe('guest', guestJoin);
		return room.observe('guest', ['join', input.target, 2, 22]);
	}
	await room.observe('guest', guestJoin);
	switch (operation) {
		case 'room.leave':
			return room.observe(input.actor, ['leave']);
		case 'room.id':
			return room.observe(input.actor, ['id', input.playerId, input.clientId]);
		case 'room.vad':
			return room.observe('guest', ['VAD', input.activity]);
		default:
			return directory(room, operation, input);
	}
}

export async function execute({ operation, input }) {
	return withServer({ forceRelayOnly: false, iceServers: [] }, async (scope, url) => {
		const roles = ['host', 'guest', 'remote'];
		if (input.mateRoom) roles.push('mate');
		const room = await session(scope, url, roles);
		const output = await observe(room, operation, input);
		return Array.isArray(output) ? output : identify(output, room.ids);
	});
}
