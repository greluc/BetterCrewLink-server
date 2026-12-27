const client = ['127.0.0.1', 4701];
const peer = ['127.0.0.1', 4702];
const ipv6Client = ['0:0:0:0:0:0:0:1', 4701];
const ipv6Peer = ['0:0:0:0:0:0:0:1', 4702];
const payload = [17, 0, 255];
const framed = [64, 1, 0, 3, 17, 0, 255];
const padded = [...framed, 0];
const request = [0, 1, 0, 0, 33, 18, 164, 66, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const failed = ['debug', 'ERROR', 'Send failed'];

const sent = (target, bytes) => ['send', ...target, bytes];
const local = (bytes) => ['local', 4703, 4702, bytes];
function row(number, line, operation, input, events) {
	return {
		id: 'S09-DATAGRAM-' + String(number).padStart(2, '0'),
		source: 'src/turnDatagrams.ts:' + line,
		operation,
		vector: { input, expected: { events, handlers: 1 } },
	};
}
function upstream(number, line, options, events) {
	return row(
		number,
		line,
		'datagram.forward',
		{ ipv6: false, local: null, frame: padded, fail: false, ...options },
		events
	);
}
function downstream(number, line, options, events) {
	return row(
		number,
		line,
		'datagram.receive',
		{ ipv6: false, bound: true, defaultHandler: true, payload, fail: false, ...options },
		events
	);
}
export const cases = [
	upstream(1, 62, { frame: framed }, [sent(peer, payload)]),
	upstream(2, 28, { ipv6: true }, [sent(ipv6Peer, payload)]),
	upstream(3, 60, { local: true, frame: framed }, [local(framed)]),
	upstream(4, 59, { local: true }, [local(framed)]),
	upstream(5, 59, { local: true, frame: [64, 1, 0, 2, 17, 18, 0, 0] }, [local([64, 1, 0, 2, 17, 18])]),
	upstream(6, 59, { local: true, frame: [64, 1, 0, 1, 17, 0, 0, 0] }, [local([64, 1, 0, 1, 17])]),
	upstream(7, 62, { local: false }, [local(framed), sent(peer, payload)]),
	upstream(8, 40, { fail: true }, [sent(peer, payload), failed]),
	downstream(9, 81, {}, [sent(client, framed)]),
	downstream(10, 72, { ipv6: true }, [sent(ipv6Client, framed)]),
	downstream(11, 73, { bound: false }, [['default', ...peer, payload]]),
	downstream(12, 73, { bound: false, defaultHandler: false }, []),
	downstream(13, 40, { fail: true }, [sent(client, framed), failed]),
	row(14, 48, 'datagram.control', { defaultHandler: true, frame: request }, [['default', ...client, request]]),
	row(15, 34, 'datagram.control', { defaultHandler: false, frame: request }, []),
];
