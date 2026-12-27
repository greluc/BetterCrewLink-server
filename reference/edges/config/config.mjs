const invalidIce = { error: 'Invalid ICE servers or relay policy' };
const invalidRelay = { error: 'Check relay credentials and port range' };
const invalidPolicy = { error: 'Relay-only mode requires TURN' };
const invalidDefinition = { error: 'Invalid integrated relay' };
const defaultRelay = {
	enabled: false,
	listeningIps: ['0.0.0.0'],
	relayIps: [],
	externalIps: null,
	minPort: 49152,
	maxPort: 65535,
	listeningPort: 3478,
	additionalListeningPorts: [],
	debugLevel: 'INFO',
	defaultUsername: '',
	defaultPassword: '',
};
const local = { enabled: true, defaultUsername: 'fixture', defaultPassword: 'fixture', minPort: 65535, maxPort: 65535 };
function builtIn(patch) {
	return { iceServers: [], integratedRelay: { ...local, ...patch } };
}
function urls(...values) {
	return { iceServers: [{ urls: values }] };
}
const stun = 'stun:voice.invalid:3478';
const secure = { urls: ['turns:[::1]:5349?transport=tcp'], username: 'fixture', credential: 'fixture' };
const external = { iceServers: [secure], forceRelayOnly: true, relayPacketTimeMs: 40 };

export const config = [
	[60, urls(false), invalidIce],
	[63, urls('voice.invalid'), invalidIce],
	[70, urls('stun:-voice.invalid'), invalidIce],
	[73, urls('stun:[1:2]'), invalidIce],
	[76, urls(stun, 'stun:voice.invalid?transport=tcp'), invalidIce],
	[78, { iceServers: [{ ...secure, urls: ['turns:[::1]:5349?transport=udp'] }] }, invalidIce],
	[95, null, { error: 'Expected peer configuration' }],
	[103, { iceServers: [], integratedRelay: null }, invalidDefinition],
	[103, { iceServers: [], integratedRelay: [] }, invalidDefinition],
	[115, builtIn({ defaultUsername: 17 }), invalidRelay],
	[116, builtIn({ defaultUsername: ' ' }), invalidRelay],
	[117, builtIn({ defaultPassword: false }), invalidRelay],
	[118, builtIn({ defaultPassword: '' }), invalidRelay],
	[119, builtIn({ listeningPort: 0 }), invalidRelay],
	[119, builtIn({ maxPort: 65536 }), invalidRelay],
	[120, builtIn({ maxPort: 65534 }), invalidRelay],
	[
		124,
		builtIn({}),
		{ forceRelayOnly: false, iceServers: [], integratedRelay: { ...defaultRelay, ...local }, relayPacketTimeMs: null },
	],
	[
		124,
		builtIn({ additionalListeningPorts: [3479] }),
		{ error: 'TURN listener ports must be unique and separate from the allocation range' },
	],
	[127, external, { ...external, integratedRelay: defaultRelay }],
	[128, { ...urls(stun), forceRelayOnly: true }, invalidPolicy],
	[128, { iceServers: [], forceRelayOnly: true }, invalidPolicy],
	[
		131,
		urls(stun),
		{ forceRelayOnly: false, iceServers: [{ urls: [stun] }], integratedRelay: defaultRelay, relayPacketTimeMs: null },
	],
].map(([line, input, expected]) => [line, { document: input }, expected]);
