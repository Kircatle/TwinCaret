# Design

## Context

The repository already has an OpenSpec configuration. This change introduces the first application, infrastructure, and tests. The two capability specifications describe the expected behavior. [Session lifecycle](specs/live-sessions/spec.md) · [Collaborative editing](specs/collaborative-editing/spec.md)

## Goals / Non-Goals

Typing must take effect in the current tab regardless of network or Redis latency. Within each session, the server must process connections, accepted edits, and disconnections in a single order. The initial deployment uses one Rust service instance. Horizontal scaling and draft persistence across browser restarts are outside the MVP.

## Decisions

### Client and editor

Preact handles the home page, session link, and connection status in JavaScript. Vite builds the static assets. Opening a session loads CodeMirror 6 with line numbers, plain text, and the `y-codemirror.next` binding. The binding supports remote cursors and selections. A plain `textarea` would require us to calculate their coordinates separately. Each open tab owns one `Y.Doc` with a root `Y.Text("code")`. Typing updates that document directly without rendering the Preact tree on every keystroke. [Preact](https://preactjs.com/) · [CodeMirror binding for Yjs](https://github.com/yjs/y-codemirror.next)

### Creation and connection

The frontend and Rust API build and deploy independently. Caddy serves the client build and proxies HTTP and WebSocket traffic to `BACKEND_URL`. The page, API, and invitation links share one browser origin. Vite proxies the same routes during development. `POST /api/sessions` creates an empty document or accepts initial binary state when recovering from an open tab. The server generates a random identifier with at least 128 bits of entropy and returns `/s/<id>` only after creating the Redis key. The share button copies the full URL. Opening the link loads the editor and connects to `/api/sessions/<id>/ws`. [WebSocket in Axum](https://docs.rs/axum/latest/axum/extract/ws/)

Connecting only checks whether the session exists. If its key is missing, the server closes the WebSocket with application code `4404`. The browser can detect this even on the first visit to an old link. Transport errors and Redis outages are temporary. A tab with an open document retains it and retries with an increasing delay. A new tab waits for initial synchronization before displaying the session contents.

### Synchronization and presence

The browser uses Yjs and the server uses the compatible Yrs implementation. Replacing the whole string with the last writer's text would lose concurrent insertions. Both sides use binary v1 updates and exchange state vectors when joining or reconnecting. Each side sends the operations the other is missing, including deletions. An open tab continues editing the same document during outages and synchronization. Delivering an update twice is safe. For the MVP, pin compatible versions of Yjs 13, the editor binding, and a version of Yrs that supports the identifiers used by that Yjs version. Verify interoperability by exchanging updates between JavaScript and Rust. [Yjs document updates](https://docs.yjs.dev/api/document-updates) · [Yrs compatibility](https://docs.rs/yrs/latest/yrs/)

One handler per session registers connections, accepts updates, and broadcasts the result in order. Registering a subscription and obtaining the initial state use the same ordering so edits made while a participant joins reach the new editor. The handler broadcasts accepted updates after the Redis write succeeds. If the outcome of a write is uncertain, it closes connections with a temporary error, discards its working copy, and reads the key again on the next connection. Clients repeat the two-way synchronization.

Awareness messages carry cursors and selection boundaries as Yjs relative positions. Each tab automatically receives an identifier and a color. The handler sends current presence to a new participant and removes the markers for a closed connection when the participant leaves or the connection times out. Only connected clients and the handler keep awareness state, separately from document text.

### Redis and session lifetime

A dedicated Redis instance runs with RDB snapshots and AOF disabled (`save ""`, `appendonly no`). Application logs also exclude document contents. Each session uses one key containing the full binary CRDT state needed to merge with an old offline replica. The format preserves operation identities, which would be lost if the service restored only the text. [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)

| Event | Key operation |
| --- | --- |
| Creation | Atomically create the key with `NX` and a TTL of 1800 seconds. This lets the link expire even if the creator never opens a WebSocket. |
| Connection and presence | Check the existing key and renew its TTL on entry. While any socket is live, renew the TTL periodically regardless of typing. Server-side ping/pong detects broken connections. |
| Accepted edit | Update the existing key with `XX KEEPTTL`. If the key is missing, end the session. Pending updates may be batched into one write on the hot path. |
| Last disconnection | Set the TTL to exactly 1800 seconds from the detected departure, stop renewing it, and release the handler. A participant joining within this window makes the session active again. |

Registering a single handler per identifier prevents a race between the last departure and a new arrival. Renewals and writes apply only to existing keys. If the process crashes, the key expires according to its most recent TTL. After the service restarts, a live key allows the session to resume. Losing all Redis memory ends the session, including for previously connected replicas. [Conditional writes in Redis](https://redis.io/docs/latest/commands/set/)

### Expiration during offline editing

When a tab with a previously opened document receives `4404`, it displays a session-ended message and an action to create a new session with the current code. The editor remains available. Choosing the action sends the replica's binary state in the creation request. On success, the client changes the URL, connects the same local replica to the new identifier, and synchronizes edits made during the request. If creation fails, the text and the action remain available. Two participants who independently create sessions receive two independent links.

## Risks / Trade-offs

- Frequent full-state writes increase Redis load. Send only updates over WebSocket and check typing responsiveness independently of snapshot write latency.
- Participants may read at different speeds. Each socket has a bounded outgoing queue. If a queue overflows, that client reconnects and receives the missing state. New participants can join regardless of how many are already connected.
- Reloading a tab destroys its offline replica. During an outage, the status message explains that unsynchronized edits are available only in the current tab.

## Migration Plan

The first deployment needs a frontend serving the client build, one Rust service, and a cache-only Redis instance. It requires no data migration. The frontend and API can run on different machines. Verify startup from independent browser contexts using the same URL. During a rollback, open tabs follow the normal reconnection flow as long as the keys are still live and the protocol format remains compatible.
