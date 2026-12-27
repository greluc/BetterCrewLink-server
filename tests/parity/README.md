# Server reference tests

Use [the reference scope](baseline/scope.json) and the [source map](source-map.json)
together. Each case name starts with a permanent ID. The case body specifies the input,
ordered actions and expected results. The [legacy inventory](baseline/legacy.json) tracks
the original tests separately. The shared desktop runner reconciles the complete expected
set with test results.

## Run locally

Use a clean checkout of the BCL server test branch with the pinned dependencies and Node 26.
Use an isolated temporary directory on the test host. Set `TEMP` and `TMP` to that directory
on Windows or `TMPDIR` on Linux. On the owner's PC use the agent's assigned scratch directory.
Avoid parallel load simulations while collecting timing measurements.

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
node reference/check.mjs
node --test reference/controls.mjs
node node_modules/typescript/bin/tsc -p tsconfig.protocol.json
node node_modules/typescript/bin/tsc
node --test
node --test tests/parity/tls.cjs
```

The standard command discovers 40 legacy tests and 41 reference cases. The separate
**S02-TLS-01** command is required for complete server results. It requires the OpenSSL
CLI. On Windows the default is the Git for Windows executable under Program Files.
On Linux it uses `openssl` from PATH. Set `BCL_PARITY_OPENSSL` to override the executable.
OpenSSL creates a one-day loopback certificate inside the disposable test directory.
The client trusts only that fixture for the HTTPS requests. The offline Docker build
runs the standard suite. A build passing on a slim image alone cannot close TLS acceptance.

For a diagnostic view of the compiled application run
`node --test --experimental-test-coverage --test-coverage-include="dist/**/*.js" --test-coverage-include-all`.
This captures in-process coverage including the adapter cases. Server copies run in
isolated child processes outside this path filter. For one case at a time, set
`BCL_PARITY_COVERAGE_DIR` to a new absolute scratch directory and run the matching file
with `node --test --test-name-pattern '^S07-CLOSE-01 ' tests/parity/close.test.cjs`.
Clear the variable after the run. The fixture passes the directory as `NODE_V8_COVERAGE`
to its child and [collects counters](lib/coverage.cjs) from live TURN workers and the
main thread before shutdown. Processes exiting on their own may emit more snapshots.
Combine all matching `bcl-reference-*/dist/*.js` entries for the case. A startup failure
can end before the workers respond. Verify which scripts each report actually contains.
The legacy suite also exercises paths outside the port scope. Keep them out of parity totals.

## Additional paired inputs

Use a compiled test checkout without a local `config/peerConfig.yml`. Set `$edges`
to a new JSON file in the task directory. The regular reference report keeps
its 82 identities. The supplement exercises 163 additional cases in thirteen groups.

```powershell
node --test reference/edges/controls.mjs
node reference/edges/run.mjs $edges
node reference/edges/check.mjs $edges
```

The signaling group starts a fresh Socket.IO server on IPv4 loopback. Its
relay assignment is a deterministic provider. Timestamps are checked against
the publication window and socket IDs are matched to the sending role.
The lobby group uses in-memory room and browser adapters. A missing host
identifier is a direct component input. Configuration and candidate parsing
use synthetic data. Missing packet duration is represented by `null`.
The channel group uses a controlled timer and local message ports. It checks
expiry, renewal, close, replacement bindings and the eight-worker boundary.
Allocation tests advance a controlled clock and observe timer disposal.
Datagrams use in-memory sockets. Lifecycle cases compare delivery before and
after release, expiry or replacement and check the new binding separately.
Pool tests start local workers, reserve loopback ports and verify reuse after a bind error. Startup tests observe
the requested ports and redirect listeners to free loopback ports before
making HTTP, HTTPS and Socket.IO requests against isolated server copies.

Eleven field pairs exercise listings, roster identity and configuration.
The room, wire and features groups add nineteen pairs over loopback. They
observe delivery per recipient, probe replies and the effect of gameinfo
on the room. A submitted listing ID and a gameinfo version are explicit
invariants. Both require positive controls. Capability and listing metadata
in these replies describe the reference server.

Each variation changes one input. An independent process repeats the combined
batch in reverse order with new IDs. V8 ranges are recorded by group and phase.
Each original also runs alone in a fresh process. Match its reply to the batch
and check the target module in the capture. A worker that exits early can leave
only pool counters. Record its error independently of worker coverage.
Only positive counts at identical compiled offsets establish exact range hits.
Keep the reviewed report and commit together. Give an independent implementation
only the `requests` array in order. Collect one `{id, output}` object per line
and run `node reference/edges/check.mjs $edges $answers` on the original test
platform with the same revision metadata. Without the second file the command
checks the reference alone.

## Public observations

| Case family | Fixture and independent expectation |
| --- | --- |
| S01 | Start with an empty ICE list. Compare environment and file precedence, occupied port, restart, flag errors, missing certificate, proxy handling and health. |
| S02 | Fetch HTTP pages, links, CSS, headers, listings and a missing route. Repeat the TLS subset with a verified certificate. |
| S03 | Compare the first configuration frame against explicit expected policy and endpoint fields. Cover defaults, empty lists, YAML errors, URL bounds and mandatory relay packet durations. |
| S04 | Open native polling and WebSocket connections, observe the upgrade, legacy polling handshake, namespace rejection, room-local voice activity, OBS filtering and new socket identity on return. |
| S05 | Check rosters before and after ownership and identity changes. The host case compares six clients, two overlapping rooms and a public listing. It must reject an injected stale listing and an extra delivery in the other room. |
| S06 | Compare publication, update, suppression, retraction, ID reuse rules and exact acknowledgements. Preserve UTF-16 limits and phase timestamps across updates. |
| S07 | Start real relay workers on ephemeral loopback listeners. Observe balanced leases, partial startup failure, configuration rejection and port reuse after HTTP close. |
| S08 | Use independent UDP endpoints to allocate, retransmit, renew, expire and release. A held allocation port forces a 508 response. Releasing it must permit a new allocation. |
| S09 | Bind a peer, reject conflicting assignments, renew the binding and verify exact payloads with and without padding in both directions. Check both the intended recipient and an unrelated socket. |
| S10 | Send reciprocal traffic through one and two listeners. Compare the peer channel number, bytes, 72 ordered payloads, a 4,097-byte payload and silence after release. |
| P01 | Check early candidates, offer collisions, optional identifiers, duplicates and a delayed answer. Verify forwarding independently from the desktop decision to accept an answer. |
| P02 | Probe once, expect no peer configuration, no membership and no effect on listener assignment. The desktop owns the timeout and cancellation tests. |

[The process adapter](lib/server.cjs) starts the compiled entry point with a fresh
configuration, empty environment except for fixture settings, and isolated copies of the
application, templates and styles. [The preload](lib/loopback.cjs) constrains the otherwise
unspecified TCP bind address to IPv4 loopback and reports the bound port over IPC.
Readiness requires a real HTTP response. Normal teardown terminates the child and removes
its directory. **S07-CLOSE-01** instead invokes the live Node HTTP server's `close()` via
the fixture IPC channel after a real TURN allocation. The child must exit with status
zero and no signal. Both UDP ports must accept new binds. This observes the close callback.
OS signal handling and any publicly reachable shutdown mechanism need separate evidence.

To replay **S05-HOST-01** against an independently started process, set `BCL_PARITY_HOST_URL`
to a dedicated origin of the form `http://127.0.0.1:PORT` without a trailing slash and run
`node --test tests/parity/host.test.cjs`. Start with zero connections, no rooms, no previous
listings, empty ICE servers and no relay requirement. The caller owns process teardown in
this mode. Clear the variable before regular runs. All other cases provision fresh targets.

[The Socket.IO driver](lib/session.cjs) assigns each role its real socket ID, preserving
changes across reconnects. A negative directory lookup serves as an ordering barrier.
The driver waits for the sender acknowledgement and then checks each recipient independently.
It compares complete event sequences, including argument boundaries and unexpected recipients.
No cross-socket delivery order is assumed. The late-event window is 100 ms. The transport cases
observe the [Engine.IO protocol](https://socket.io/docs/v4/engine-io-protocol/) and
[Socket.IO protocol](https://socket.io/docs/v4/socket-io-protocol/).

[The UDP fixture](lib/turn.cjs) uses loopback only and the synthetic account defined in
[the relay settings](lib/relay.cjs). Its [packet encoding](lib/stun.cjs) follows
[STUN](https://www.rfc-editor.org/rfc/rfc8489.html) and
[TURN](https://www.rfc-editor.org/rfc/rfc8656.html) for the subset used here.
Two requests may overlap. The server may discard an in-flight duplicate or return another
success. All replies must identify the same allocation. After renewal to one second the
fixture leaves 250 ms scheduling margin before reallocating. For silence checks the
observation window is 100 ms. Set user-facing audio budgets separately from these local test bounds.

## Local configuration checks

The [configuration suite](config.test.cjs) includes two cases that never start a server.
**S03-LEVEL-01** checks the default and all eight accepted log levels with the relay
enabled and disabled. Invalid values must produce the log level error.
**S03-ADDRESS-01** distinguishes the settings parser from local routing. The parser
preserves address strings, lists and per-listener mappings, including malformed values.
The routing decision uses a single concrete IPv4 relay address or falls back to the
listening addresses when the relay list is empty. The cases neither bind addresses
nor establish that a TURN deployment can use them.

## Isolated adapter observations

The [adapter suite](adapters.test.cjs) supplements the wire tests. These three cases
exercise internal behaviour independently of network failures.

- **S09-SEND-01** completes one send with an error and one successfully in each UDP
  direction. Each error must reach the diagnostic sink exactly once with its own message.
  Check the destination, frame and payload bounds on both attempts.
- **S10-SEND-01** drives a real local route with a simulated client socket. The callback
  reports a failed delivery once, rewrites the next channel correctly and stops receiving
  frames after the relay closes. A UDP timeout alone cannot establish a send error.
- **S08-RESERVE-01** distinguishes pending duplicates from a downstream discard.
  The reviewed `node-turn` 0.0.6 allocator in `lib/methods/allocate.js` calls only
  `reply.addAttribute`, `reply.resolve` and `reply.reject`. The test pins the version,
  LF-normalised SHA-256 and call names. An in-flight duplicate takes the direct discard
  branch at `src/turnAllocations.ts:47`. The wrapper at line 59 is unreachable through
  that allocator. A substitute allocation listener invokes it to verify that the pending
  tuple becomes reusable. Keep this reserve check separate from wire acceptance.

## Source decisions and outstanding evidence

The source map keys are pinned paths. Positions are one-based line and column pairs
from [the source inventory](baseline/sources.json). Rows with empty position arrays describe
interface-only files. Each of the 144 function positions has one proposed disposition.
Case links describe an observable effect or a supporting test. They do not prove execution
of every branch.

- **108 behaviour positions** have candidate public observations.
- **17 internal-support positions** require review of worker selection, batching,
  timing, diagnostic controls and the allocator reserve alongside the observable outcomes.
- **18 excluded-mobile positions** are outside the desktop/server port.
- **One client-owned position** mirrors desktop negotiation policy. Check it in the desktop suite.

The shared load scenarios, real voice output and measurements on independent machines
remain separate. Additional evidence is needed for container lifecycle and networking,
native Linux AMD64 and ARM64, per-case branch and function coverage, independent review,
sustained load, link saturation, the ten-minute channel deadline and failure recovery.
A reference run alone cannot close B2.

## Worker delivery

[S10-DRAIN-01](drain.test.cjs) fills a pair of linked worker ports with 512
distinct frames and records two rejected attempts before the first positive
acknowledgement. The next send succeeds. A reverse binding on the same ordered
port marks the end of the last batch. The test compares every accepted frame in
order and checks that the route refuses delivery after release. Actual UDP
fallback and sustained load require separate observations.

## Native comparison

The [reference workflow](../../.github/workflows/reference.yml) verifies the native
architecture and runs the HTTP, TLS, Socket.IO and TURN checks on each Linux runner.
The [input lock](../../reference/b0.json) covers the test files and inputs. The workflow
checks all 82 case results against it and runs five report controls and four capture controls.
S07-SAMPLE-01 uses two synthetic workers to check current utilisation, sampling
order, clock skew and repeated deltas against the same starting counters.
The test uses the compiled pool without opening sockets or starting threads.
The [reporter](verify.mjs) checks the expected legacy titles and the
[additional IDs](baseline/additional.json). A missing or duplicate test fails the job.
After compilation, run `node reference/coverage/run.mjs <new-report-path>` with
Node 26.15.1. Each case runs separately. The [module sets](../../reference/coverage/groups.json)
specify the direct and isolated modules observed for each case. The runner rejects
missing modules, unexpected process contexts and invalid ranges. It repeats six
relay cases twice to measure variability. The extra runs do not increase the case count.
In `ranges.json` each capture stores a relative module path, the isolation flag and
blocks as `[functionName, isBlockCoverage, ranges]`. A range contains the inclusive
start and exclusive end in UTF-16 code units of the compiled file, then the V8 hit count.
Compare the JavaScript and source map hashes before mapping or combining captures.

The image smoke check runs without published ports. The report records test execution
and the image ID separately. The two jobs do not publish an image or approve a release.

## Paired relay arrivals

Run the supplemental order capture after compilation. The original pool receives
two frames per pair without an intervening wait. One and two workers use the same
payloads, channels and padding. The five size pairs cover both sides of the
4,082-byte worker payload limit and the opposite send order.

```powershell
$env:BCL_ORDER_REPORT = Join-Path $env:RUNNER_TEMP 'order.json'
node --test tests/parity/order/controls.mjs tests/parity/order/capture.mjs
node tests/parity/order/check.mjs $env:BCL_ORDER_REPORT
```

Use a fresh output path for each run. The report retains the arrival order, digest,
channel and length for every frame. Pair indices start at zero. The first list in
`inverted` covers one worker and the second covers two. Loss, duplication, altered
bytes and wrong channels fail capture. The separate strict check exits with code 1
for any inversion. CI uses `--observe` to emit an explicit warning and retain the
measured BCL result alongside the 82 cases. An `ordered` value of `false` remains
a failed ordering requirement even if the capture job succeeds.

## Controlled delivery and binding replacement

From the compiled server root, choose a fresh report path and run the three
scenarios in sequence. Each uses local endpoints and two workers. Three rounds
are recorded with the same inputs.

```powershell
$env:BCL_DELIVERY_REPORT = Join-Path $env:RUNNER_TEMP 'delivery.json'
node --test tests/parity/delivery/capture.mjs
node --test tests/parity/delivery/controls.mjs
node tests/parity/delivery/check.mjs $env:BCL_DELIVERY_REPORT
```

The queue scenario holds acknowledgements for 512 messages. The next two
messages travel over UDP before worker delivery resumes for message 515.
The delayed scenario additionally holds message 512 while the two UDP
messages arrive. The replacement scenario reuses the same port with a new
binding. Only the second message may reach the new channel.

The reference check validates paths, contents, acknowledgements, binding
generations and observed order. The strict check separately requires send
order and exits with code 1 on inversion. CI uses `--observe` to retain the
report and warn about the inversion. These controlled local sequences
measure routing behavior independently of distributed load tests.

## HTTP and HTTPS with delayed room departures

Run the following checks after compilation with the same temporary directory
and OpenSSL setup. The capture starts isolated loopback listeners and uses
fresh client connections for each scenario.

```powershell
$env:BCL_TRANSPORT_REPORT = Join-Path $env:RUNNER_TEMP 'transport.json'
node --test tests/parity/transport/controls.mjs tests/parity/transport/capture.mjs
```

Use a fresh destination for each run. Each listener serves the same eight
requests, including a missing page. The comparison checks the actual body
length and records all headers. Dates, entity tags and response lengths can
vary. The health endpoint reports its own protocol and uptime. The default
homepage offers a desktop link only for a valid HTTPS origin.

Two rooms share player and client numbers. The former host leaves or
disconnects after the replacement host publishes a listing, either in the
original room or after switching rooms. Each run checks the recipients of
roster and activity events, directory contents and the final connection
counts. Socket identifiers are represented by participant roles.

## Additional server flow comparisons

Run both orders with Node 26 after compilation. Use a fresh report path.

```powershell
$env:BCL_FLOW_REPORT = Join-Path $env:RUNNER_TEMP 'flow.json'
node --test tests/parity/flow/controls.mjs tests/parity/flow/capture.mjs
```

The 21 [vectors](flow/vectors.json) cover directory entries and transitions,
voice activity, host changes, relay configuration and datagram completions.
The adapter receives only the operation and its input. The comparison checks
the entire ordered response. Each negative control substitutes another
response from the same operation.

The directory uses a controlled clock. Voice tests record server events at
the socket boundary. The client handles those events in its own suite.
Relay tests execute the compiled configuration, pool and worker logic with
a simulated listener. Datagram tests complete pending sends in the specified
order. These checks require no external services. Live listener and transport
tests remain separate.
