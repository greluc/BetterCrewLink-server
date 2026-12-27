const plans = [
	{ at: [0, 60000, 120001], renew: [[60000, 180]], expires: [120000, 240000, 240000] },
	{ at: [0, 119999, 120000, 120001], renew: [[119999, 120]], expires: [120000, 239999, 239999, 239999] },
	{
		at: [0, 30000, 120001, 140000, 150001, 225000],
		renew: [
			[30000, 120],
			[140000, 120],
		],
		expires: [120000, 150000, 150000, 260000, 260000, 260000],
	},
	{
		at: [0, 80000, 120001, 220000, 260001, 299999],
		renew: [
			[80000, 180],
			[220000, 180],
		],
		expires: [120000, 260000, 260000, 400000, 400000, 400000],
	},
];
function expectedStep(time, index, expiry) {
	return {
		time,
		expiry: [expiry, expiry],
		active: [true, true],
		deliveries: [
			{ target: 4802, frame: [64, 2, 0, 3, 17, index, 255] },
			{ target: 4801, frame: [64, 1, 0, 3, 29, index, 0] },
		],
	};
}
export const cases = plans.map(({ at, renew, expires }, index) => ({
	id: 'ref207/S09-RENEW-0' + (index + 1),
	operation: 'listener.renew',
	input: {
		initialSeconds: 120,
		at,
		renew,
		payloads: at.map((_, n) => [
			[17, n, 255],
			[29, n, 0],
		]),
	},
	expected: {
		steps: at.map((t, i) => expectedStep(t, i, expires[i])),
		replies: renew.flatMap(([time, seconds]) => [
			[time, 4801, seconds],
			[time, 4802, seconds],
		]),
	},
}));
export const requests = cases.map(({ id, operation, input }) => ({ id, operation, input }));
export const answers = cases.map(({ id, expected }) => ({ id, output: expected }));
