import { EventEmitter } from 'node:events';
import { mock } from 'node:test';
import { manageAllocations } from '../../../dist/turnAllocations.js';
export { cases } from './vectors.mjs';
export function vary({ operation, input }) {
	if (operation === 'allocation.attach') input.handlers = input.handlers === 1 ? 0 : 1;
	else if (operation === 'allocation.release') input.replace = !input.replace;
	else throw new Error(operation);
}

function fixture(handlers) {
	const server = Object.assign(new EventEmitter(), {
		allocations: {},
		defaultAllocatetLifetime: 30,
		maxAllocateLifetime: 120,
	});
	for (let i = 0; i < handlers; i++)
		server.on('allocate', () => {
			throw new Error('Unexpected allocation request');
		});
	return server;
}
function attach({ handlers }) {
	const server = fixture(handlers);
	const counts = () => ({ handlers: server.listenerCount('allocate'), channels: server.listenerCount('channel_bind') });
	try {
		manageAllocations(server);
	} catch (error) {
		if (error.constructor !== Error) throw error;
		return { ready: false, ...counts(), error: error.message };
	}
	return {
		ready: true,
		...counts(),
		defaultSeconds: server.defaultLifetime,
		maximumSeconds: server.maxAllocateTimeout,
	};
}
function release({ replace }) {
	const server = fixture(1);
	manageAllocations(server);
	const leases = server.allocations;
	const closed = [],
		expired = [];
	const expiryMs = 100;
	const lease = (key, name) => ({
		sockets: [{ close: () => closed.push(name) }],
		timer: setTimeout(() => {
			expired.push(name);
			delete leases[key];
		}, expiryMs),
	});
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		leases.active = lease('active', 'first');
		leases.other = lease('other', 'other');
		leases.active = replace ? lease('active', 'next') : leases.active;
		const afterAssign = closed.slice();
		delete leases.active;
		delete leases.active;
		const afterRemoval = closed.slice();
		mock.timers.tick(expiryMs);
		return { afterAssign, afterRemoval, afterExpiry: closed, expired, remaining: Object.keys(leases) };
	} finally {
		mock.timers.reset();
	}
}
export function execute({ operation, input }) {
	if (operation === 'allocation.attach') return attach(input);
	if (operation === 'allocation.release') return release(input);
	throw new Error(operation);
}
