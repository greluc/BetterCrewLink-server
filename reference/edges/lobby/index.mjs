import { EventEmitter } from 'node:events';
import { VoiceLobby } from '../../../dist/voiceLobby.js';
import { LobbyDirectory } from '../../../dist/lobbyDirectory.js';
import { voices, browsers } from './vectors.mjs';
import { home } from './home.mjs';
import { pages } from './pages.mjs';
export const cases = [...voices, ...browsers, ...pages];

function fixture() {
	const events = [];
	const to = (target) => ({ emit: (...message) => events.push([target, ...message]) });
	const io = { to };
	const directory = new LobbyDirectory(io);
	function socket(id) {
		const rooms = new Set();
		return { id, to, ...to(id), join: (room) => rooms.add(room), leave: (room) => rooms.delete(room) };
	}
	return { events, io, directory, socket };
}

function voice(operation, { code, hosted, listing, founder, guest, membership }) {
	const { io, directory, socket, events } = fixture();
	const lobby = new VoiceLobby(code, io, directory);
	const a = socket('A'),
		b = socket('B');
	lobby.join(a, founder, hosted);
	if (hosted) directory.publish(code, listing);
	if (membership === 'joined' || membership === 'departed') lobby.join(b, guest, false);
	if (membership === 'departed') lobby.leave(b);
	const status = () => ({ host: lobby.isHost(b.id), allowed: lobby.canPublish(b) });
	const before = status();
	events.length = 0;
	if (operation === 'VoiceLobby.join') lobby.join(b, guest, false);
	else lobby.claim(b);
	return {
		before,
		after: status(),
		size: lobby.size,
		founderHost: lobby.isHost(a.id),
		visible: directory.list().map((entry) => entry.id),
		events,
	};
}
function entry({ stateTime, mobileHost, ...fields }) {
	return { ...fields, timeValid: Number.isSafeInteger(stateTime) && stateTime > 0 };
}

function browse({ code, publications, remove, acknowledge, id }) {
	const { directory, events } = fixture();
	const browser = new EventEmitter();
	directory.attach(browser);
	for (const listing of publications) directory.publish(code, listing);
	for (const target of remove) directory.remove(target);
	const replies = [];
	function receive(...args) {
		if (args.length === 4) args[3] = entry(args[3]);
		replies.push(args);
	}
	browser.emit('join_lobby', id, acknowledge ? receive : undefined);
	for (const message of events) if (message[1] === 'update_lobby') message[2] = entry(message[2]);
	return { events, visible: directory.list().map(entry), replies };
}

export function execute({ operation, input }) {
	if (operation === 'VoiceLobby.claim' || operation === 'VoiceLobby.join') return voice(operation, input);
	if (operation === 'Directory.home') return home(input);
	if (operation === 'LobbyDirectory.join') return browse(input);
	throw Error(operation);
}
export function vary({ operation, input }) {
	if (operation === 'Directory.home') input.server = input.server === null ? 'https://extra.invalid' : null;
	else if (operation === 'LobbyDirectory.join') input.acknowledge = !input.acknowledge;
	else input.hosted = !input.hosted;
}
