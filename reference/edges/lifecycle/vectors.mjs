const delivered = [[64, 1, 0, 3, 17, 0, 255]];
const replacement = [[64, 2, 0, 3, 17, 0, 255]];
function step(number, line, route, change, after = [], rebound = []) {
	const file = route === 'local' ? 'turnChannels' : 'turnDatagrams';
	return {
		id: 'S09-STATE-' + String(number).padStart(2, '0'),
		source: 'src/' + file + '.ts:' + line,
		operation: 'lifecycle.' + route,
		vector: { input: { change }, expected: { before: delivered, after, rebound } },
	};
}

export const cases = [
	{
		id: 'S09-STATE-01',
		source: 'src/turnDatagrams.ts:49',
		operation: 'lifecycle.fragment',
		vector: { input: { frame: [64, 1, 0] }, expected: { events: [], handlers: 1 } },
	},
	step(2, 81, 'peer', 'beforeExpiry', delivered),
	step(3, 71, 'peer', 'release'),
	step(4, 71, 'peer', 'replace'),
	step(5, 75, 'peer', 'unbind'),
	step(6, 75, 'peer', 'atExpiry'),
	step(7, 75, 'peer', 'afterExpiry'),
	step(8, 53, 'local', 'beforeExpiry', delivered),
	step(9, 48, 'local', 'release'),
	step(10, 48, 'local', 'replace'),
	step(11, 49, 'local', 'rebind', [], replacement),
	step(12, 50, 'local', 'atExpiry'),
	step(13, 50, 'local', 'afterExpiry'),
];
