import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { parsePeerConfig } from '../../../dist/peerConfig.js';
import { startRelayPool } from '../../../dist/relayPool.js';
import { createLocalRoutes } from '../../../dist/localRelay.js';

const threads = createRequire(import.meta.url)('node:worker_threads');
const workerCode = readFileSync(new URL('../../../dist/relayWorker.js', import.meta.url), 'utf8');

async function observeWorker(workerData) {
	const ready = Promise.withResolvers();
	let options, user;
	class Listener {
		constructor({ listeningIps, relayIps, externalIps, debugLevel }) {
			options = [listeningIps, relayIps, externalIps, debugLevel];
			this.socket = Object.assign(new EventEmitter(), { getRecvBufferSize: () => 524288 });
			this.network = { sockets: [this.socket] };
		}
		addUser(...args) { user = args; }
		start() { queueMicrotask(() => this.socket.emit('listening')); }
	}
	const imports = {
		'node:events': { once },
		'node:worker_threads': { workerData, parentPort: { postMessage: ready.resolve } },
		'node-turn': Listener,
		'./turnAllocations': { manageAllocations() {} },
		'./localRelay': { createLocalRoutes },
	};
	runInNewContext(workerCode, {
		exports: {},
		require(name) {
			assert.ok(Object.hasOwn(imports, name), name);
			return imports[name];
		},
	});
	assert.equal(await ready.promise, 'ready');
	return { options, user };
}

export async function relay(t, input) {
	let settings;
	try {
		settings = parsePeerConfig(JSON.stringify({ iceServers: [], integratedRelay: { enabled: true, ...input } })).integratedRelay;
	} catch (error) {
		return { error: error.message };
	}
	let data;
	function worker(_path, { workerData }) {
		data = workerData;
		const events = new EventEmitter();
		queueMicrotask(() => events.emit('message', 'ready'));
		return Object.assign(events, { terminate: () => events.removeAllListeners() });
	}
	t.mock.method(threads, 'Worker', worker);
	const pool = await startRelayPool(settings, 'dummy.invalid');
	const lease = pool.acquire();
	try {
		const result = await observeWorker(data);
		return { local: Array.isArray(data.links), ...result, lease: [lease.server.username, lease.server.credential] };
	} finally {
		lease.release();
		await pool.stop();
	}
}
