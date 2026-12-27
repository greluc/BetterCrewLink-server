const config = { forceRelayOnly: false, iceServers: [] };
const capability = { signaling: 1, mobileFrame: 1 };
const answered = { events: [], replies: [capability] };
const silent = { events: [], replies: [] };
function probe(capabilitiesOnly, consume, expected) {
	return { input: { capabilitiesOnly, consume }, expected };
}
function gameinfo(version) {
	return {
		input: { version },
		expected: {
			delivery: {},
			rooms: 1,
			activity: { receiver: [['VAD', { activity: true, client: { playerId: 1, clientId: 11 }, socketId: 'sender' }]] },
		},
	};
}
export const cases = [
	{
		id: 'P02-PROBEFIELD-01',
		source: 'src/signaling.ts:24',
		operation: 'features.probe',
		field: 'ClientEvents/voice_capabilities',
		vector: probe(true, false, answered),
		alternative: probe(false, false, { events: [['clientPeerConfig', config]], replies: [] }),
	},
	{
		id: 'P02-PROBEFIELD-02',
		source: 'src/signaling.ts:26',
		operation: 'features.probe',
		field: 'VoiceCapabilities/signaling',
		vector: probe(true, false, answered),
		alternative: probe(true, true, silent),
	},
	{
		id: 'S04-GAMEINFO-01',
		source: 'src/signaling.ts:49',
		operation: 'features.gameinfo',
		field: 'ClientEvents/gameinfo',
		vector: gameinfo(1),
		alternative: gameinfo(2),
		invariant: true,
	},
];
