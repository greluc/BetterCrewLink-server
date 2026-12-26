const assert = require('node:assert/strict');
const { once } = require('node:events');
const { takeCoverage } = require('node:v8');
const { isMainThread, parentPort } = require('node:worker_threads');

const workers = new Set();

if (isMainThread) {
	process.on('worker', (worker) => {
		workers.add(worker);
		worker.once('exit', () => workers.delete(worker));
	});
} else {
	parentPort.once('message', (command) => {
		assert.equal(command, 'capture');
		takeCoverage();
		parentPort.postMessage('captured');
	});
}

module.exports = async function capture() {
	await Promise.all([...workers].map(async (worker) => {
		const reply = once(worker, 'message');
		worker.postMessage('capture');
		assert.deepStrictEqual(await reply, ['captured']);
	}));
	takeCoverage();
};
