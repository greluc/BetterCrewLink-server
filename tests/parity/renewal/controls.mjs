import assert from 'node:assert/strict';
import { cases, answers } from './cases.mjs';
import { verify } from './compare.mjs';
assert.equal(cases.length, 4);
assert.equal(new Set(cases.map((row) => row.id)).size, cases.length);
assert.deepEqual(answers[1].output.steps[2], {
	time: 120000,
	expiry: [239999, 239999],
	active: [true, true],
	deliveries: [
		{ target: 4802, frame: [64, 2, 0, 3, 17, 2, 255] },
		{ target: 4801, frame: [64, 1, 0, 3, 29, 2, 0] },
	],
});
assert.deepEqual(answers[2].output.replies, [
	[30000, 4801, 120],
	[30000, 4802, 120],
	[140000, 4801, 120],
	[140000, 4802, 120],
]);
assert.deepEqual(answers[3].output.steps.at(-1).expiry, [400000, 400000]);
verify(answers);
const changes = [
	(r) => r.replies.pop(),
	(r) => r.replies[0][2]++,
	(r) => r.replies.reverse(),
	(r) => r.steps.pop(),
	(r) => r.steps[2].time++,
	(r) => (r.steps[2].active[0] = false),
	(r) => r.steps[2].expiry[1]++,
	(r) => r.steps[2].deliveries.reverse(),
	(r) => r.steps[2].deliveries[0].target++,
	(r) => r.steps[2].deliveries[1].frame[1]++,
	(r) => r.steps[2].deliveries[0].frame[4]++,
	(r) => r.steps[2].deliveries.push(r.steps[2].deliveries[0]),
];
for (const change of changes) {
	const rows = structuredClone(answers);
	change(rows[1].output);
	assert.throws(() => verify(rows), assert.AssertionError);
}
for (const wrong of [
	answers.toReversed(),
	answers.slice(1),
	[...answers, answers[0]],
	[answers[1], ...answers.slice(1)],
])
	assert.throws(() => verify(wrong), assert.AssertionError);
console.log('Four positive cases, 16 comparison controls');
