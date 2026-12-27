import assert from 'node:assert/strict';
import { stripVTControlCharacters } from 'node:util';
import { launch, loopback } from '../../../tests/parity/lib/server.cjs';
import { certificate, read } from '../../../tests/parity/lib/tls.cjs';
import { fence, get, open } from '../../../tests/parity/lib/session.cjs';
export { cases } from './vectors.mjs';
export function vary({ operation, input }) {
	switch (operation) {
		case 'startup.listener':
			input.port = input.port === null ? '9737' : null;
			break;
		case 'startup.file':
			input.config = input.config === 'iceServers: []\n' ? null : 'iceServers: []\n';
			break;
		case 'startup.noHost':
			input.enabled = !input.enabled;
			break;
		default:
			throw new Error(operation);
	}
}

function options(operation, input) {
	switch (operation) {
		case 'startup.listener':
			return {
				env: { HTTPS: input.https ? 'on' : 'off', PORT: input.port ?? undefined, NAME: 'Reference' },
				dotEnv: input.filePort === null ? undefined : 'PORT=' + input.filePort + '\n',
			};
		case 'startup.file':
			return { config: input.config };
		case 'startup.noHost':
			return {
				env: { HOSTNAME: undefined },
				config: {
					iceServers: [],
					integratedRelay: {
						enabled: input.enabled,
						listeningIps: [loopback],
						relayIps: [loopback],
						defaultUsername: 'fixture',
						defaultPassword: 'fixture',
					},
				},
			};
		default:
			throw new Error(operation);
	}
}
function failure({ diagnostic, exitCode }) {
	const output = stripVTControlCharacters(diagnostic);
	const error = output.match(/^(?:Error: |.*?<error> )(.+)$/im);
	assert.ok(error, output);
	return { exitCode, error: error[1] };
}
async function config(scope, url) {
	const { socket, events } = await open(scope, url);
	await fence(socket);
	assert.equal(events.length, 1);
	assert.equal(events[0][0], 'clientPeerConfig');
	return events[0][1];
}

export async function execute({ operation, input }) {
	const cleanup = new AsyncDisposableStack();
	const scope = { after: (fn) => cleanup.defer(fn) };
	try {
		let ca;
		const result = await launch(scope, {
			...options(operation, input),
			observePort: true,
			prepare: input.https
				? async (dir) => {
						ca = await certificate(dir);
					}
				: undefined,
		});
		if (!result.address) return failure(result);
		const { address, port, requestedPort } = result.address;
		assert.equal(address, loopback);
		const url = (input.https ? 'https://' : 'http://') + loopback + ':' + port;
		if (operation === 'startup.file') return await config(scope, url);
		const { uptime, ...health } = input.https ? JSON.parse(await read(url + '/health', ca)) : await get(url, '/health');
		assert.ok(Number.isFinite(uptime) && uptime > 0);
		return { requestedPort, health };
	} finally {
		await cleanup.disposeAsync();
	}
}
