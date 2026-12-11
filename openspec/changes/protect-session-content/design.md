# Design

## Context

See [proposal.md](proposal.md) for the motivation. Requirements: [content protection](specs/content-protection/spec.md) · [creator recognition](specs/live-sessions/spec.md) · [collaborative editing changes](specs/collaborative-editing/spec.md)

Sessions have no accounts. The Redis adapter picks a random 128-bit identifier and stores the snapshot under it with `SET NX EX`. The WebSocket handshake carries no participant data. The server ends a client's initial synchronization with an empty `READY` frame (kind 5), and the released client ignores frame bodies of that kind. CodeMirror runs its `copy`, `cut`, and `dragstart` handlers only when the event has not been canceled yet. With an empty selection, it copies the whole current line.

No browser API lets a page block screenshots, screen recording, or screen sharing. `Permissions-Policy: display-capture` only restricts the page's own capture calls. Enterprise browser policies can block captures, but a web page cannot set them.

## Goals / Non-Goals

**Goals:**

- The server decides who the creator is, using a secret that never appears in the link or in page scripts.
- Existing Redis data, TTL handling, the link format, and released clients keep working.
- Guest restrictions are on by default and come off only after the server confirms the creator role.

**Non-Goals:**

- Guaranteed prevention of captures, photos of the screen, or extraction through developer tools, extensions, or network inspection. The text has to reach the guest's browser to be displayed.
- Accounts, moving the creator role to another browser, or read-only guests.
- Blocking developer tools or checking on the server who creates a session from existing text. A guest who can extract the replica can also read the text directly.

## Decisions

### The session identifier is derived from a creator key

On creation, the session service generates a random 128-bit creator key, hex-encoded. The identifier is the first 16 bytes of SHA-256 over a fixed domain prefix and the key, also hex-encoded, so links keep the current 32-character format. The store receives the identifier, creates the key with `SET NX EX`, and reports a collision. The service then draws a new key. To verify a participant, the server hashes the presented key and compares the result with the identifier from the URL.

Verification is stateless. It needs no additional Redis key or TTL bookkeeping, survives API restarts, and gives the same answer on every instance. A pinned test vector protects the derivation, because changing it would demote the creators of live sessions.

Alternatives considered:

- Storing a key hash in Redis next to the snapshot needs a second key or a hash type, plus atomic TTL updates for both on every touch.
- An HMAC with a server secret would require a persistent, shared secret across restarts and instances.
- A flag kept only in the browser could be forged from the console.

### A path-scoped cookie carries the key

`POST /api/sessions` responds with `Set-Cookie: twincaret_creator=<key>; Path=/api/sessions/<id>; Max-Age=2592000; HttpOnly; SameSite=Strict`. The browser sends the cookie only with requests for that session's API path, including the WebSocket upgrade. Page scripts never read it. Caddy and the Vite proxy forward the headers. Without a `Domain` attribute, the cookie belongs to the frontend origin that made the request, and every tab in the creator's browser profile shares it. Thirty days exceeds any realistic session, and each cookie only reaches its own session. The cookie omits `Secure` because the README supports plain HTTP on private networks, where the document travels unencrypted anyway.

Alternatives considered:

- Keeping the key in `localStorage` and sending it in the query string or a first frame exposes it to page scripts. A query string can also end up in proxy logs, and a first frame adds a protocol step before synchronization.

### The role travels in the sync-complete frame

The room records each member's role when the member joins. The `READY` reply to that member now carries one byte, 1 for the creator and 0 for a guest. Released clients ignore the body. A new client that receives an empty body treats the participant as a guest. On first connection, the client mounts the editor only after `READY`, so it knows the role before it shows any text. Every reconnection reports the role again.

Alternatives considered:

- A new frame kind would break released tabs during deployment. They treat unknown frames as protocol errors and would reconnect in a loop.

### A guard enforces guest restrictions in the page

A protection feature module installs capture-phase window listeners while the participant is a guest.

| Input | Guest behavior |
| --- | --- |
| `copy`, `cut`, `dragstart`, `contextmenu` | Cancel and show the notice. Form fields, such as the fallback link field, are exempt. A canceled event also stops CodeMirror's handlers, so a cut deletes nothing and an empty selection copies no line. |
| `Ctrl` or `Command` with the physical `P` or `S` key | Cancel and show the notice. `KeyboardEvent.code` keeps this working on non-Latin layouts. |
| A modifier key pressed while `Meta` and `Shift` are held, or `PrintScreen` | Cover the code. |
| Any other key, or a pointer event without `Meta` and `Shift` | Remove the screenshot cover. The operating system swallows the final key of a screenshot shortcut, so a key reaching the page means none started. |
| `PrintScreen` released | Cover the code and replace the clipboard with empty text. |
| Window `blur` and `focus` | Cover the code and remove the cover. |

The screenshot cover does not come off when modifiers are released. While macOS draws its selection crosshair, the page may still receive key releases, and the capture finishes later. The cover is an opaque layer over the editor with `pointer-events: none`. It leaves the editor's DOM, selection, and focus untouched. A print style sheet hides the guest's editor and shows a notice.

The session page starts in guest mode and removes the guard only when `READY` confirms the creator role. If a later `READY` reports a guest, the guard returns.

### A watermark identifies the guest

A layer over the guest's editor tiles an SVG background. The image shows the participant label from the replica's awareness state, the first eight characters of the session identifier, and the local date and time. The time refreshes every 30 seconds. The layer is semi-transparent, uses `pointer-events: none`, and has `aria-hidden`. The creator sees the same label next to the guest's cursor, which links a leaked capture to a participant.

### Only the creator can carry text into a new session

The session page offers to create a new session with this code only when the last confirmed role was creator. A guest's tab says that only the creator can continue. A successful request sets the cookie for the new session, so the forking tab reconnects as its creator. The server still accepts seeded creation from anyone. See the non-goals.

## Risks / Trade-offs

- [A determined guest can bypass page restrictions or photograph the screen.] → The README and the guest notices promise deterrence, not prevention. The watermark makes captures attributable.
- [The cover hides code from guests who watch while another window has focus, such as a video call.] → The creator is unaffected, and the code returns as soon as the guest focuses the window.
- [On macOS, editing shortcuts such as redo and selecting to a line edge also start with Command and Shift, so guests see a brief cover.] → The next key removes the cover immediately.
- [On Windows, the operating system handles Print Screen before the page sees it, and the Snipping Tool may have already saved the capture.] → Replacing the clipboard covers the classic behavior. The README states this limit.
- [Clearing cookies, using another browser profile, or blocking cookies makes the creator a guest.] → This follows from having no accounts. The README explains where the role is stored.
- [The creator's browser keeps one small cookie per created session.] → Each cookie is sent only to its own session and expires after 30 days.

## Migration Plan

1. Deploy the API, then the frontend. The released frontend ignores the role byte and the cookie. While the API lags behind, the new frontend receives no role, treats everyone as a guest, and hides recovery.
2. Sessions created before the API update have no creator key, so everyone joins them as a guest until they expire.
3. To roll back, revert the frontend and then the API. The link format and Redis data do not change.
