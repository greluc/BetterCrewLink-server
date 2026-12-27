import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { lateEventWindow } from '../lib/session.cjs';
import { players } from './contracts.mjs';
import { participants } from './peers.mjs';

const alpha = 'ALPHA1',
	bravo = 'BRAVO2';
const leaveDelayMs = 150;
const trailingWindowMs = 2 * lateEventWindow;

async function joinRoom(step, code, names) {
	const members = {};
	for (const name of names) {
		const info = players[name],
			first = names[0] === name;
		const self = [['setClients', { ...members }]];
		if (!first) self.push(['setHost', 11]);
		const notifications = Object.fromEntries(Object.keys(members).map((role) => [role, [['join', name, info]]]));
		const events = await step(name, 'join', code, info.playerId, info.clientId, first);
		assert.deepEqual(events, { ...notifications, [name]: self });
		members[name] = info;
	}
}
async function publish(step, name, code, title, id) {
	const listing = {
		title,
		host: 'Test',
		server: 'local',
		language: 'en',
		mods: 'NONE',
		isPublic: true,
		current_players: 2,
		max_players: 15,
		gameState: 0,
	};
	const events = await step(name, 'lobby', code, listing);
	const data = events.W[0][1];
	assert.ok(Number.isSafeInteger(data.stateTime) && data.stateTime > 0);
	assert.deepEqual(events, { W: [['update_lobby', { ...listing, mobileHost: false, id, stateTime: data.stateTime }]] });
	return data;
}

export async function handoff(context, { move, disconnect }) {
	const room = await participants(context, [...Object.keys(players), 'W']);
	const { step } = room;
	assert.deepEqual(await step('W', 'lobbybrowser', true), { W: [['new_lobbies', []]] });
	await joinRoom(step, alpha, ['A', 'B', 'C']);
	await joinRoom(step, bravo, ['X', 'Y']);
	await publish(step, 'A', alpha, 'Old', 0);
	const other = await publish(step, 'X', bravo, 'Other', 1);
	const change = await step('B', 'setHost', alpha, 12);
	const active = await publish(step, 'B', alpha, 'New', 2);
	const switched = move ? await step('A', 'join', bravo, 4, 14) : null;
	await wait(leaveDelayMs);
	const late = disconnect ? await room.disconnect('A') : await step('A', 'leave');
	const repeat = disconnect ? null : await step('A', 'leave');
	const firstRoom = await step('B', 'VAD', true);
	const otherRoom = await step('X', 'VAD', true);
	await wait(trailingWindowMs);
	const trailing = await room.drain();
	const { connectionCount: connected, lobbiesCount: rooms } = await context.json('/health');
	const listings = await context.json('/lobbies');
	assert.deepEqual(listings, [other, active]);
	return {
		change,
		switched,
		late,
		repeat,
		firstRoom,
		otherRoom,
		entries: listings.map((v) => [v.id, v.title]),
		connected,
		rooms,
		trailing,
	};
}
