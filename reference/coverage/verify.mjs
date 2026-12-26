import assert from 'node:assert/strict';

/** Keep original UTF-16 offsets, including every zero-count range. */
export function ranges(functions, length) {
	assert.ok(functions.length);
	return functions.map(({ functionName, isBlockCoverage, ranges }) => {
		assert.equal(typeof functionName, 'string');
		assert.equal(typeof isBlockCoverage, 'boolean');
		assert.ok(ranges.length);
		return [functionName, isBlockCoverage, ranges.map(({ startOffset, endOffset, count }) => {
			assert.ok([startOffset, endOffset, count].every(Number.isSafeInteger));
			assert.ok(startOffset >= 0 && startOffset < endOffset && endOffset <= length && count >= 0);
			return [startOffset, endOffset, count];
		})];
	});
}

/** Check module membership separately for test processes and isolated server copies. */
export function checkModules(expected, samples) {
	const paths = isolated => samples.filter(s => s.isolated === isolated).map(s => s.path);
	assert.deepEqual([...new Set(paths(false))].sort(), expected.direct);
	assert.deepEqual([...new Set(paths(true))].sort(), expected.isolated);
}

/** Require one reviewed module set for each case. */
export function checkGroups(cases, groups) {
	const entries = groups.flatMap(group => {
		assert.ok(group.ids.length && group.direct.length + group.isolated.length);
		return group.ids.map(id => [id, group]);
	});
	assert.deepEqual(entries.map(([id]) => id).sort(), cases.map(item => item.id).sort());
	return new Map(entries);
}
