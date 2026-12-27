export { cases } from './vectors.mjs';

export async function execute({ operation, input }) {
	if (operation === 'isPeerSignal') {
		const { isPeerSignal } = await import('../../../dist/protocol/peerSignal.js');
		return isPeerSignal(input);
	}
	if (operation !== 'parsePeerConfig') throw new Error('Unsupported operation ' + operation);
	const { parsePeerConfig } = await import('../../../dist/peerConfig.js');
	try {
		const { relayPacketTimeMs, ...settings } = parsePeerConfig(JSON.stringify(input.document));
		return { ...settings, relayPacketTimeMs: relayPacketTimeMs ?? null };
	} catch (error) {
		if (error.constructor !== Error) throw error;
		return { error: error.message };
	}
}

function varyCandidate(input) {
	const { candidate } = input;
	if (candidate === null || Array.isArray(candidate)) input.candidate = { candidate: '' };
	else if (typeof candidate.candidate !== 'string') candidate.candidate = '';
	else if (typeof candidate.sdpMid === 'number') candidate.sdpMid = null;
	else if (typeof candidate.usernameFragment === 'number') candidate.usernameFragment = null;
	else candidate.sdpMLineIndex = candidate.sdpMLineIndex === 0 || candidate.sdpMLineIndex === null ? -1 : 0;
}

function varyConfig(input) {
	const { document } = input;
	if (document === null) input.document = { iceServers: [] };
	else if (document.forceRelayOnly) document.forceRelayOnly = false;
	else if (document.integratedRelay?.enabled) document.integratedRelay.enabled = false;
	else if (Object.hasOwn(document, 'integratedRelay')) document.integratedRelay = {};
	else {
		const endpoints = document.iceServers[0].urls;
		endpoints[endpoints.length - 1] = 'stun:[::1]';
	}
}

export function vary({ operation, input }) {
	if (operation === 'isPeerSignal') return varyCandidate(input);
	if (operation === 'parsePeerConfig') return varyConfig(input);
	throw new Error('Unsupported operation ' + operation);
}
