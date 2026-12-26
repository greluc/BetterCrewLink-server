const { Server } = require('node:net');
const capture = process.env.NODE_V8_COVERAGE ? require('./coverage.cjs') : undefined;

// BCL leaves the HTTP bind address unspecified. Keep its temporary listener on loopback.
const listen = Server.prototype.listen;
Server.prototype.listen = function (port, ready) {
	Server.prototype.listen = listen;
	this.once('listening', () => {
		process.once('message', async (command) => {
			if (capture) await capture();
			if (command === 'close') this.close();
			else if (command === 'capture' && capture) process.send('captured');
			else throw new Error('Unsupported fixture command');
		});
		process.send(this.address());
	});
	return listen.call(this, port, '127.0.0.1', ready);
};
