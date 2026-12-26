const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { dirname } = require('node:path');
const { compileFunction } = require('node:vm');

function poolWith(Worker) {
	const file = require.resolve('../../../dist/relayPool');
	const load = compileFunction(readFileSync(file, 'utf8'), ['exports', 'require', '__dirname'], { filename: file });
	const bindings = new Map([
		['node:worker_threads', { Worker }],
		['node:events', require('node:events')],
		['node:path', require('node:path')],
		['./localRelay', { canRouteLocally: () => false }],
	]);
	const api = {};
	load(api, (name) => {
		assert.ok(bindings.has(name), name);
		return bindings.get(name);
	}, dirname(file));
	return api.startRelayPool;
}

/** Preserve the starting counter for every sample of the same worker. */
function counters({ current, start, deltas }) {
	let calls = 0;
	return {
		eventLoopUtilization(...args) {
			const phase = calls++;
			if (phase < 2) {
				assert.equal(args.length, 0);
				return phase === 0 ? { utilization: current } : start;
			}
			assert.equal(args.length, 1);
			assert.strictEqual(args[0], start);
			return deltas[phase - 2];
		},
	};
}

exports.observeWorkers = async ({ workers }) => {
	const [listeningPort, ...additionalListeningPorts] = workers.map(row => row.port);
	const stopped = [];
	class MeteredWorker extends EventEmitter {
		constructor(_path, { workerData }) {
			super();
			this.port = workerData.listeningPort;
			this.performance = counters(workers.find(row => row.port === this.port));
			queueMicrotask(() => this.emit('message', 'ready'));
		}
		terminate() {
			stopped.push(this.port);
		}
	}
	const start = poolWith(MeteredWorker);
	const pool = await start({ listeningPort, additionalListeningPorts, minPort: 10200, maxPort: 10201 }, 'synthetic.invalid');
	try {
		const utilization = pool.utilization();
		const sample = pool.sampleWorkers();
		return { utilization, intervals: workers[0].deltas.map(() => sample()) };
	} finally {
		await pool.stop();
		assert.deepStrictEqual(stopped, workers.map(row => row.port));
	}
};
