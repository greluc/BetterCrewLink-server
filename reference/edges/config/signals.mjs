const candidate = { candidate: '', sdpMLineIndex: 0, sdpMid: 'voice', usernameFragment: 'fixture' };
export const signals = [
	[17, null, false],
	[17, [], false],
	[20, { ...candidate, candidate: 2 }, false],
	[21, { ...candidate, sdpMLineIndex: -1 }, false],
	[21, { ...candidate, sdpMLineIndex: 1.5 }, false],
	[22, { ...candidate, sdpMid: 0 }, false],
	[23, { ...candidate, usernameFragment: 1 }, false],
	[23, candidate, true],
	[23, { candidate: '', sdpMLineIndex: null, sdpMid: null, usernameFragment: null }, true],
].map(([line, value, expected]) => [line, { type: 'candidate', candidate: value }, expected]);
