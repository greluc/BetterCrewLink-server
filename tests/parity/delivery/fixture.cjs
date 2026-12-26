const { Worker } = require('node:worker_threads');
const { Socket } = require('node:dgram');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');
const { now, channel: decode } = require('./frames.cjs');
const { channel, limitMs } = require('./recipe.json');
const { ports, pool } = require('../lib/relay.cjs');
const { endpoint } = require('../lib/turn.cjs');
const { linkWorkers } = require(join(__dirname, '../../../dist', 'localRelay.js'));
async function session(t, mode) {
	const events = [];

	const numbers = await ports(t, 4);
	const listeners = numbers.slice(0, 2),
		slots = numbers.slice(2);
	const ranges = slots.map((minPort, i) => ({ minPort, maxPort: minPort, listeningPort: listeners[i] }));
	const links = linkWorkers(ranges);
	const settings = pool(listeners).integratedRelay;
	const workers = [];
	let failure;
	const rows = (stage) => events.filter((e) => e.stage === stage);
	const until = async (test, label) => {
		const deadline = now() + limitMs * 1000;
		while (!test()) {
			if (failure) throw failure;
			if (now() > deadline) throw Error('Deadline ' + label + ' ' + JSON.stringify(events.slice(-3)));
			await pause(2);
		}
		if (failure) throw failure;
	};
	const original = Socket.prototype.emit;
	Socket.prototype.emit = function (kind, ...args) {
		if (kind === 'message' && args[1].port === listeners[1] && (args[0][0] & 192) === 64) {
			events.push(decode('received', args[0]));
		}
		return original.call(this, kind, ...args);
	};
	let stopping = false;
	t.after(async () => {
		Socket.prototype.emit = original;
		stopping = true;
		await Promise.all(workers.map((w) => w.terminate()));
		if (failure) throw failure;
	});
	for (const [i, range] of ranges.entries()) {
		const w = new Worker(join(__dirname, '../../../dist', 'relayWorker.js'), {
			workerData: { ...settings, ...range, links: links[i] },
			transferList: links[i].map((l) => l.port),
			execArgv: ['--require', join(__dirname, 'observe.cjs')],
		});
		workers.push(w);
		w.on('error', (e) => {
			failure = e;
		});
		w.on('exit', (code) => {
			if (!stopping) failure = Error('Worker exit ' + code);
		});
		w.on('message', (entry) =>
			events.push(entry === 'ready' ? { stage: 'ready', at: now(), worker: i } : { ...entry, worker: i })
		);
	}
	await until(() => rows('ready').length === 2, 'startup');
	const [a, b] = await Promise.all(listeners.map((p) => endpoint(t, p)));
	assert.equal((await a.allocate()).port, slots[0]);
	assert.equal((await b.allocate()).port, slots[1]);
	await a.channel(channel.left, slots[1]);
	await b.channel(channel.right, slots[0]);
	await until(() => rows('bindingIn').length === 2, 'bindings');
	const gate = async (i, kind) => {
		const before = rows('gate').length;
		workers[i].postMessage(kind);
		await until(() => rows('gate').length > before, 'gate');
		assert.equal(rows('gate').at(-1).kind, kind);
	};
	return { a, b, gate, rows, until, events, slots, run: { mode, events, listeners, slots } };
}
module.exports = { session };
