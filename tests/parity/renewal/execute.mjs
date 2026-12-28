import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { observe } from './fixture.mjs';

const require = createRequire(import.meta.url);
const api = {
	manageAllocations: require('../../../dist/turnAllocations.js').manageAllocations,
	createLocalRoutes: require('../../../dist/localRelay.js').createLocalRoutes,
	Address: require('node-turn/lib/address'),
	Allocation: require('node-turn/lib/allocation'),
	Refresh: require('node-turn/lib/methods/refresh'),
	ChannelBind: require('node-turn/lib/methods/channelBind'),
};

export function execute(queries) {
	return queries.map(({ id, operation, input }) => {
		assert.equal(operation, 'listener.renew');
		return { id, output: observe(input, api) };
	});
}
