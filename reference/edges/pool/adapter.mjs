import { bind, ports, pool } from '../../../tests/parity/lib/relay.cjs';
import { loopback } from '../../../tests/parity/lib/server.cjs';
import { startRelayPool } from '../../../dist/relayPool.js';
import { canRouteLocally } from '../../../dist/localRelay.js';

async function start(settings, held) {
	try {
		return { running: await startRelayPool(settings, loopback), error: null };
	} catch (error) {
		if (held && error.code === 'EADDRINUSE') {
			await new Promise((resolve) => held.close(resolve));
			return { running: await startRelayPool(settings, loopback), error: error.code };
		}
		if (!settings.listeningIps.length && error.message === 'No TURN listener configured') {
			return { running: null, error: error.message };
		}
		throw error;
	}
}

function assignments(running, ordered, release) {
	const urls = ordered.map((port) => 'turn:' + loopback + ':' + port + '?transport=udp');
	const seen = [];
	const active = [];
	function acquire() {
		const lease = running.acquire();
		active.push(lease);
		seen.push(urls.indexOf(lease.server.urls));
	}
	for (let index = 0; index < 4; index++) acquire();
	active.splice(release, 1)[0].release();
	acquire();
	acquire();
	for (const lease of active) lease.release();
	return seen;
}

export async function observe(input) {
	const cleanup = [];
	const t = { after: (fn) => cleanup.push(fn) };
	try {
		const held = input.occupied ? await bind(t) : null;
		const ordered = await ports(t, input.count - (held ? 1 : 0));
		if (held) ordered.push(held.address().port);
		const settings = pool(ordered).integratedRelay;
		settings.relayIps = [loopback, '127.0.0.2'].slice(0, input.relayAddresses);
		if (input.empty) settings.listeningIps = [];
		const local = canRouteLocally(settings.relayIps, settings.listeningIps);
		const { running, error } = await start(settings, held);
		let seen = [];
		if (running) {
			try {
				seen = assignments(running, ordered, input.release);
			} finally {
				await running.stop();
			}
		}
		const rebound = [];
		for (const port of ordered) {
			const socket = await bind(t, port);
			rebound.push(socket.address().port === port);
		}
		return { local, error, assignments: seen, rebound };
	} finally {
		await Promise.all(cleanup.map((fn) => fn()));
	}
}
