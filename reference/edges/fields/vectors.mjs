import assert from 'node:assert/strict';
import { cases as rooms } from '../lobby/index.mjs';
import { cases as configs } from '../config/vectors.mjs';

const ice = 'ICEServer/';
const relay = 'IntegratedRelaySettings/';

function directory(advert, full = false) {
	return {
		events: [['lobbybrowser', 'update_lobby', advert]],
		visible: [advert],
		replies: [full ? [1, 'Lobby unavailable or full'] : [0, 'RIVER', 'local', advert]],
	};
}

function listings() {
	const source = 'S06-BROWSE-01';
	const entry = base(source).vector.expected.visible[0];
	const examples = [
		['host', 'ABCDEFGHIJK', 'ABCDEFGHIJ'],
		['max_players', 2, 2],
		['language', 'zh-Hant', 'zh-Ha'],
		['mods', 'abcdefghijklmnopqrstu', 'ABCDEFGHIJKLMNOPQRST'],
	];
	for (const [field, input, value] of examples) {
		const first = base(source).vector.input;
		first.acknowledge = true;
		const second = structuredClone(first);
		second.publications[0][field] = input;
		pair(
			'Listing/' + field,
			source,
			first,
			second,
			directory(entry),
			directory({ ...entry, [field]: value }, field === 'max_players')
		);
	}
}

function identity() {
	const source = 'S05-CLAIM-06';
	const { input, expected } = base(source).vector;
	const next = structuredClone(input);
	next.founder.playerId = 8;
	const changed = structuredClone(expected);
	changed.events[0][2].A.playerId = 8;
	pair('Client/playerId', source, input, next, expected, changed);
}

function settings() {
	const invalid = 'Invalid ICE servers or relay policy';
	const external = 'S03-PARSE-19';
	const examples = [
		[ice + 'username', external, 'iceServers.0.username', '   ', invalid],
		[ice + 'credential', external, 'iceServers.0.credential', '', invalid],
		[
			'PeerConfig/relayPacketTimeMs',
			external,
			'relayPacketTimeMs',
			30,
			'relayPacketTimeMs requires forceRelayOnly and must be 20 or 40',
		],
		['PeerConfig/iceServers', external, 'iceServers', null, invalid],
		[relay + 'minPort', 'S03-PARSE-17', 'integratedRelay.minPort', 0, 'Check relay credentials and port range'],
	];
	for (const [field, source, key, value, error] of examples) {
		const { input, expected } = base(source).vector;
		const next = structuredClone(input);
		const parts = key.split('.');
		const property = parts.pop();
		const parent = parts.reduce((obj, name) => obj[name], next.document);
		parent[property] = value;
		pair(field, source, input, next, expected, { error });
	}
}

function identifier() {
	const id = 'S06-BROWSE-08';
	const { input, expected } = base(id).vector;
	const first = structuredClone(input),
		second = structuredClone(input);
	first.publications[2] = { ...first.publications[2], id: 76 };
	second.publications[2] = { ...second.publications[2], id: 77 };
	pair('Listing/id', id, first, second, expected, expected);
}
const lines = new Map([
	['Listing/host', 76],
	['Listing/max_players', 78],
	['Listing/language', 79],
	['Listing/mods', 80],
	['Listing/id', 74],
	['Client/playerId', 40],
	[ice + 'username', 80],
	[ice + 'credential', 82],
	['PeerConfig/relayPacketTimeMs', 100],
	['PeerConfig/iceServers', 97],
	[relay + 'minPort', 119],
]);
const originals = new Map([...rooms, ...configs].map((t) => [t.id, t]));
export const cases = [];
function base(id) {
	assert.ok(originals.has(id), id);
	return structuredClone(originals.get(id));
}
function pair(field, sourceId, input, second, expected, other) {
	const { operation, source: anchor } = base(sourceId);
	const source = anchor.split(':')[0] + ':' + lines.get(field);
	assert.ok(lines.has(field), field);
	const id = sourceId.slice(0, 3) + '-FIELD-' + String(cases.length + 1).padStart(2, '0');
	cases.push({
		id,
		source,
		operation,
		field,
		vector: { input, expected },
		alternative: { input: second, expected: other },
		invariant: field === 'Listing/id',
	});
}
for (const generate of [listings, identity, settings, identifier]) generate();
