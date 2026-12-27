import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import { LobbyDirectory } from '../../../dist/lobbyDirectory.js';
import { createSignalingServer } from '../../../dist/signaling.js';

function directory(t, emit = () => {}) {
	t.mock.timers.enable({ apis: ['Date'], now: 1200 });
	return new LobbyDirectory({ to(room) {
		assert.equal(room, 'lobbybrowser');
		return { emit };
	} });
}

export function listing(t, input) {
	const lobbies = directory(t);
	const browser = new EventEmitter();
	lobbies.attach(browser);
	lobbies.publish('ROOM', input);
	let join;
	browser.emit('join_lobby', 0, (...args) => { join = args; });
	return { lobby: lobbies.list()[0], join };
}

export function times(t, steps) {
	const lobbies = directory(t);
	return steps.map(([gameState, when]) => {
		t.mock.timers.setTime(when);
		lobbies.publish('ROOM', { gameState, isPublic: true, stateTime: -9 });
		const row = lobbies.list()[0];
		return [row.id, row.gameState, row.stateTime];
	});
}

export function flags(t, steps) {
	const emitted = [];
	const lobbies = directory(t, (name, value) => {
		emitted.push(typeof value === 'number' ? [name, value] : [name, value.id, value.isPublic]);
	});
	for (const [isPublic, isPublic2] of steps) lobbies.publish('ROOM', { isPublic, isPublic2 });
	return emitted;
}

export function voice(t, { host, other, first }) {
	const { io } = createSignalingServer(createServer(), { iceServers: [] });
	t.after(() => io.close());
	const events = [];
	function target(room) {
		return { emit(name, ...args) {
			if (name !== 'setHost' && name !== 'VAD') return;
			assert.ok(room === 'voice:ROOM' || room === 'peer');
			events.push([name, ...args]);
		} };
	}
	t.mock.method(io, 'to', target);
	function participant(id) {
		const inbox = new EventEmitter();
		io.sockets.emitReserved('connection', {
			id, handshake: {}, on: inbox.on.bind(inbox), to: target, emit: target(id).emit,
			join() {}, leave() {},
		});
		return inbox;
	}
	const owner = participant('owner');
	const peer = participant('peer');
	owner.emit('join', 'ROOM', 3, host, true);
	peer.emit('join', 'ROOM', 4, other, false);
	peer.emit('VAD', first);
	peer.emit('VAD', 42);
	peer.emit('VAD', !first);
	owner.emit('leave');
	return events;
}
