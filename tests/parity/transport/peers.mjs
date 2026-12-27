import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { fence, responseDeadline } from '../lib/session.cjs';

function byRole(value, roles) {
	if (typeof value === 'string') return roles.get(value) ?? value;
	if (Array.isArray(value)) return value.map((item) => byRole(item, roles));
	if (value && typeof value === 'object')
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [roles.get(k) ?? k, byRole(v, roles)]));
	return value;
}

export async function participants({ connect, json }, names) {
	const peers = new Map(),
		roles = new Map();
	for (const name of names) {
		const peer = await connect();
		await fence(peer.socket);
		roles.set(peer.socket.id, name);
		assert.deepEqual(peer.events.splice(0), [['clientPeerConfig', { forceRelayOnly: false, iceServers: [] }]]);
		peers.set(name, peer);
	}
	assert.equal(roles.size, peers.size);
	async function drain() {
		await Promise.all([...peers.values()].map((peer) => fence(peer.socket)));
		const events = {};
		for (const [role, p] of peers) if (p.events.length) events[role] = byRole(p.events.splice(0), roles);
		return events;
	}
	async function step(role, ...args) {
		const { socket } = peers.get(role);
		socket.emit(...args);
		await fence(socket);
		return drain();
	}
	async function disconnect(role) {
		peers.get(role).socket.close();
		peers.delete(role);
		const signal = AbortSignal.timeout(responseDeadline);
		while ((await json('/health')).connectionCount !== peers.size) await wait(10, undefined, { signal });
		return drain();
	}
	return { drain, step, disconnect };
}
