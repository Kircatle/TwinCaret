# Tasks

## 1. Creator recognition on the server

- [x] 1.1 Derive each session identifier from a random creator key in the session service, and let the store create the given identifier and report collisions. Verify with Rust unit tests that a generated key matches its identifier, that forged keys, other sessions' keys, and missing keys do not, and that a pinned test vector holds. The existing integration test must still see unique 32-character links with a TTL of 1800 seconds.
- [x] 1.2 Return the creator key in a path-scoped `HttpOnly` cookie from `POST /api/sessions`, read it during the WebSocket upgrade, record each member's role, and append the role byte to `READY`. Verify with an integration test that the cookie attributes match the design and that a client presenting the creator cookie, even among other cookies, receives role 1. A client without the cookie, with a forged key, or with another session's key must receive role 0.

## 2. Role in the client and creator-only recovery

- [x] 2.1 Read the role from `READY` in the connection, treat an empty body as a guest, and expose the role from the session hook. Verify with a unit test that a role byte of 1 reports the creator and an empty body reports a guest.
- [x] 2.2 Show the participant's role on the session page and offer recovery after expiration only to the creator. A guest's tab explains that only the creator can continue. Update the recovery browser test so that two tabs of the creator's browser create independent sessions and are recognized as their creators. A guest's expired tab must keep its text, accept input, and offer no recovery action.

## 3. Guest restrictions

- [x] 3.1 Add the guest guard for copying, cutting, dragging, the context menu, and the print and save shortcuts, along with the blocked-action notice and the print style sheet. Verify with unit tests, including the form field exemption. A browser test must show that a guest's copy, cut, and empty-selection copy leave the clipboard and document unchanged and show the notice. It must also show that drag, context menu, print, and save are canceled, that print output hides the guest's code, that a guest's paste reaches the creator, and that the creator copies normally.
- [x] 3.2 Cover the guest's code while the window is out of focus, after screenshot shortcut modifiers, and on Print Screen, and replace the clipboard on Print Screen. Verify with unit tests of the guard state and a browser test. The test must show the cover on blur, on Command or Windows with Shift, and on Print Screen. It must also show that focus, the next key, or a pointer movement removes the cover, that typing continues afterward, and that the creator is never covered.
- [x] 3.3 Overlay the guest's editor with the watermark. Verify in a browser test that it shows the participant label the creator sees next to the guest's cursor and the session prefix, that the guest can type through it, and that the creator has none.
- [x] 3.4 Keep restrictions on until the creator is confirmed. Verify in a browser test that the creator stays unrestricted after a reload and in a second tab of the same browser. After the creator's cookies are cleared and the tab reconnects, the tab must apply guest restrictions.
- [x] 3.5 Document the creator role, the guest restrictions, their limits, and the deployment order in the README. Verify that the README matches the implemented cookie, controls, and migration plan.

## 4. Integration check

- [x] 4.1 Run `cargo fmt --all -- --check`, `cargo test --workspace`, `cargo build -p twincaret`, `npm --prefix web run build`, `npm --prefix web test`, and `openspec validate protect-session-content --strict`. Verify that every check passes.

## Workflow follow-up

- Commit the change with its OpenSpec artifacts and push it according to `AGENTS.md`.
- Archive the change after review.
