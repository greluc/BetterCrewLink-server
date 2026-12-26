const { Server } = require('node:net');

// BCL leaves the HTTP bind address unspecified. Keep its temporary listener on loopback.
const listen = Server.prototype.listen;
Server.prototype.listen = function (port, ready) {
	Server.prototype.listen = listen;
	this.once('listening', () => process.send(this.address()));
	return listen.call(this, port, '127.0.0.1', ready);
};
