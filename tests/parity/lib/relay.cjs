const { createSocket } = require('node:dgram');
const { once } = require('node:events');
const { loopback } = require('./server.cjs');

async function bind(t, port = 0) {
	const socket = createSocket('udp4');
	let closed = false;
	socket.once('close', () => { closed = true; });
	t.after(() => {
		if (!closed) return new Promise((resolve) => socket.close(resolve));
	});
	socket.bind(port, loopback);
	await once(socket, 'listening');
	return socket;
}

async function ports(t, count) {
	const sockets = [];
	for (let i = 0; i < count; i++) sockets.push(await bind(t));
	const values = sockets.map((socket) => socket.address().port);
	await Promise.all(sockets.map((socket) => new Promise((resolve) => socket.close(resolve))));
	return values;
}

function pool([listeningPort, ...additionalListeningPorts]) {
	const minPort = 20000;
	return {
		forceRelayOnly: true,
		iceServers: [],
		integratedRelay: {
			enabled: true, listeningPort, additionalListeningPorts,
			listeningIps: [loopback], relayIps: [loopback],
			minPort, maxPort: minPort + 99,
			defaultUsername: 'fixture', defaultPassword: 'synthetic', debugLevel: 'OFF',
		},
	};
}

module.exports = { bind, ports, pool };
