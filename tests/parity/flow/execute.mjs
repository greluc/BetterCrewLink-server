import { sendResults } from './datagrams.mjs';
import { flags, listing, times, voice } from './rooms.mjs';
import { relay } from './relay.mjs';

const operations = new Map([
	['turnDatagrams.sendResults', sendResults],
	['ProtocolFlow.flags', flags],
	['ProtocolFlow.listing', listing],
	['ProtocolFlow.times', times],
	['ProtocolFlow.voice', voice],
	['ProtocolFlow.relay', relay],
]);

export function execute(t, name, input) {
	const observe = operations.get(name);
	if (!observe) throw new Error('Unsupported operation ' + name);
	return observe(t, input);
}
