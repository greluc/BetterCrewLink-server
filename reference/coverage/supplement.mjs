import assert from 'node:assert/strict';
import { queries, expected } from '../../tests/parity/flow/contract.mjs';
import { requests as renewals, answers as renewed } from '../../tests/parity/renewal/cases.mjs';
import { requests as rooms, answers as delivered } from '../../tests/parity/rooms/cases.mjs';

const targets = new Map([
	['ProtocolFlow.flags', 'lobbyDirectory'],
	['ProtocolFlow.listing', 'lobbyDirectory'],
	['ProtocolFlow.times', 'lobbyDirectory'],
	['ProtocolFlow.voice', 'signaling'],
	['ProtocolFlow.relay', 'relayPool'],
	['turnDatagrams.sendResults', 'turnDatagrams'],
	['listener.renew', 'turnAllocations'],
	['rooms.handoff', 'signaling'],
]);

function called(samples, module, name) {
	return samples.some(({ path, isolated, blocks }) =>
		path === 'dist/' + module + '.js' && !isolated &&
		blocks.slice(1).some(([fn, , ranges]) => (!name || fn === name) && ranges[0][2] > 0)
	);
}

export function checkTarget(operation, samples, expected) {
	assert.ok(targets.has(operation), operation);
	if (operation === 'ProtocolFlow.relay') {
		assert.ok(called(samples, 'peerConfig', 'parsePeerConfig'));
		assert.equal(called(samples, targets.get(operation), 'startRelayPool'), !Object.hasOwn(expected, 'error'));
		return;
	}
	assert.ok(called(samples, targets.get(operation)), operation);
}

function entries(requests, answers) {
	assert.equal(requests.length, answers.length);
	return requests.map((request, i) => {
		assert.equal(request.id, answers[i].id);
		return { request, answer: answers[i] };
	});
}

export const supplemental = [
	...entries(queries, expected),
	...entries(renewals, renewed),
	...entries(rooms, delivered),
];
assert.equal(new Set(supplemental.map(({ request }) => request.id)).size, supplemental.length);
