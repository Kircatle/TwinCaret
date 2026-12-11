# Tasks

## 1. Application foundation and data exchange

- [x] 1.1 Create an Axum application in Rust and a Preact client in JavaScript with Vite. Verify independent builds and client loading from a separate server that proxies HTTP and WebSocket traffic to the configured API address.
- [x] 1.2 Pin compatible versions of Yjs, Yrs, and the CodeMirror binding. Test v1 updates in both directions between JavaScript and Rust, including concurrent insertions, deletion, Unicode, and redelivery.
- [x] 1.3 Add a local startup configuration with Redis in cache-only mode and write brief startup instructions. Follow them from a clean state, check the RDB and AOF settings, and confirm that the previous key is gone after a Redis restart.

## 2. Sessions and invitations

- [x] 2.1 Implement creation of empty sessions and sessions seeded with CRDT state. Use an integration test to verify unique links, initial contents, a TTL of 1800 seconds, and a failure response when Redis is unavailable.
- [x] 2.2 Implement WebSocket connections and ordered event handling per session. Verify isolation between two links, distinct outcomes for a missing key and a temporary failure, and joining while someone edits the document.
- [x] 2.3 Track live connections, implement ping/pong, and release empty sessions. Use a controlled clock or a shorter test TTL to verify an idle connection, a return before expiration, a second departure by the last participant, and expiration at the boundary. Test the race between the last departure and a new arrival.

## 3. Editor and online synchronization

- [x] 3.1 Allow session creation from the home page, add the session route, and support copying the link. In two independent browser contexts, verify access without registration, distinct links, and the session-ended status on a first visit to an expired link.
- [x] 3.2 Connect CodeMirror to a single local Yjs text document. Verify multiline paste, indentation, line numbering after deleting a line, and copied text without line numbers.
- [x] 3.3 Implement two-way synchronization on entry, conditional writes to Redis, and broadcasts of accepted updates. Verify identical text in three clients after insertions at the same position, recovery from Redis after restarting the Rust service, and reconnection of a slow client whose queue overflows.
- [x] 3.4 Transmit presence separately from text. In browsers, verify remote cursor movement without typing, a word staying selected when a line is inserted before it, and markers disappearing when a tab closes or the connection drops.

## 4. Offline edits and recovery

- [x] 4.1 Keep the local replica editable during a network outage and show the connection status while retrying. Verify edits on both sides of the outage and during synchronization, including redelivery of an insertion after the sender loses the response.
- [x] 4.2 Distinguish an expired session from a temporary server failure. Verify recovery of the original session after a temporary Redis write error and retention of local text after confirmed expiration. Reloading before transmission should discard only unsynchronized local edits.
- [x] 4.3 Allow creation of a new session from the tab's text after expiration. Verify that typing remains available when creation fails and while a successful request is pending, that the new link contains all lines typed, and that the old link stays expired. Independent creation from two tabs should produce two links.

## 5. End-to-end acceptance

- [x] 5.1 Exercise the flow in three isolated browser contexts against a separately started frontend, API, and Redis. The creator shares the link, the invitees edit one line concurrently, the creator leaves, and one invitee types offline and reconnects. Compare the entire text and cursors in the remaining editors.
- [x] 5.2 Disconnect all participants, wait for expiration using a test TTL, and create a new session from a previously open tab. Open both links in a clean browser and verify the results against the recovery specification.

## Acceptance status

All 15 tasks passed acceptance. GitHub Actions ran the Rust tests and build, the Vite production build, and 10 JavaScript tests covering the transport, Redis, Yjs/Yrs interoperability, and browser flows. The three-browser scenario also passed three repeat runs with real clipboard paste. The Compose smoke test starts the frontend and API independently and checks that the Redis key disappears after a restart. [Acceptance run](https://github.com/Kircatle/TwinCaret/actions/runs/48733129321)
