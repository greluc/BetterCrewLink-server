import { setup } from './fixture.mjs';
async function measure({ config, claim, move, cut, frames }) {
	const fixture = await setup(config);
	const { connect, disconnect, send, id, capture, configurations, listings, sizes } = fixture;
	const publish = (alias) =>
		send(alias, 'lobby', alias === 'F' ? 'BRAVO' : 'ALPHA', {
			host: alias,
			isPublic: true,
			current_players: 5,
			max_players: 8,
			gameState: 0,
		});
	const signal = (sender, to, data) => send(sender, 'signal', { to, data });
	const join = (alias, room, player) => send(alias, 'join', room, player, player + 10, player === 1);
	try {
		for (const alias of 'ABCDEFGHIJ') await connect(alias);
		await send('D', 'VAD', true);
		const before = await capture();
		for (const [index, alias] of [...'ABCDEFGHIJ'].entries())
			await join(alias, index < 5 ? 'ALPHA' : 'BRAVO', (index % 5) + 1);
		await publish('A');
		await publish('F');
		const initialHosts = await capture();
		const membership = [sizes()],
			hosts = [listings()];
		const target = id('A');
		await signal('A', id('D'), frames.offer);
		const offered = await capture();
		const held = { to: target, data: structuredClone(frames.answer) };
		if (claim) await send('B', 'setHost', ...claim);
		const handoff = await capture();
		hosts.push(listings());
		await publish('A');
		hosts.push(listings());
		await publish('B');
		hosts.push(listings());
		const sender = cut === 'disconnect' ? 'D2' : 'D';
		if (cut === 'disconnect') {
			await disconnect('D');
			await connect(sender);
		} else await send('D', 'leave');
		await send(sender, 'VAD', true);
		const outside = await capture();
		if (move) await join('I', 'ALPHA', 4);
		const swapped = await capture();
		fixture.watch(sender);
		await join(sender, move ? 'BRAVO' : 'ALPHA', 4);
		const rejoined = await capture();
		membership.push(sizes());
		await send(sender, 'signal', held);
		await signal(sender, target, frames.candidate);
		const late = await capture();
		await signal(sender, id(move ? 'F' : 'A'), frames.control);
		const current = await capture();
		for (const value of [true, 'yes', false]) await send(sender, 'VAD', value);
		const activity = await capture();
		const remaining = await fixture.finish();
		return {
			configurations,
			sizes: membership,
			hosts,
			before,
			initialHosts,
			offered,
			claim: handoff,
			outside,
			swapped,
			rejoined,
			late,
			current,
			activity,
			remaining,
		};
	} finally {
		await fixture.close();
	}
}
export async function execute(rows) {
	const observations = [];
	for (const { id, input } of rows) observations.push({ id, output: await measure(input) });
	return observations;
}
