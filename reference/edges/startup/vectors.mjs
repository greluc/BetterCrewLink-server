function listener(n, https, port, filePort, requestedPort) {
	return {
		id: 'S01-LISTEN-0' + n,
		source: 'src/index.ts:18',
		operation: 'startup.listener',
		vector: {
			input: { https, port, filePort },
			expected: {
				requestedPort,
				health: {
					address: https ? 'https://127.0.0.1' : 'http://127.0.0.1',
					name: 'Reference',
					connectionCount: 0,
					lobbiesCount: 0,
				},
			},
		},
	};
}
function file(n, config, expected) {
	return {
		id: 'S03-FILE-0' + n,
		source: 'src/peerConfig.ts:134',
		operation: 'startup.file',
		vector: { input: { config }, expected },
	};
}
const fallback = { forceRelayOnly: false, iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
export const cases = [
	listener(1, false, null, null, '9736'),
	listener(2, true, null, null, '443'),
	listener(3, false, '8092', null, '8092'),
	listener(4, true, '8443', null, '8443'),
	listener(5, false, null, '8080', '8080'),
	listener(6, false, '8091', '8080', '8091'),
	{
		id: 'S01-HOSTNAME-01',
		source: 'src/index.ts:41',
		operation: 'startup.noHost',
		vector: {
			input: { enabled: true },
			expected: { exitCode: 1, error: 'You must set the HOSTNAME environment variable to use the TURN server.' },
		},
	},
	file(1, null, fallback),
	file(2, '', { exitCode: 1, error: 'Expected peer configuration' }),
	file(3, 'iceServers: []\n', { forceRelayOnly: false, iceServers: [] }),
	file(4, 'forceRelayOnly: false\n', fallback),
	file(5, 'iceServers:\n  - urls: stun:voice.invalid:3478\n', {
		forceRelayOnly: false,
		iceServers: [{ urls: 'stun:voice.invalid:3478' }],
	}),
];
