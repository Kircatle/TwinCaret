# Proposal

## Why

A session creator, such as an interviewer presenting a task, needs to show code to participants without letting them take it away. Today every participant has the same rights. Anyone with the link can copy or print the text, capture the screen, or carry the text into a new session after expiration.

## What Changes

- The server recognizes the browser that created a session as its creator. Everyone else who opens the link is a guest. The creator role depends on a secret kept by the creating browser and verified by the server. The shared link does not contain it.
- Guests keep editing and pasting. The page stops them from copying, cutting, or dragging text out of the document, opening the context menu, printing, and saving the page. The creator keeps normal clipboard and browser behavior.
- Browsers give web pages no way to block screenshots, screen recording, or screen sharing. For guests, the page deters capture instead. It covers the code while the window is out of focus or a known screenshot shortcut is in progress, and it overlays a watermark with the participant's label, the session, and the time so that leaked captures can be traced.
- **BREAKING**: After a session expires, only the creator's tab offers to create a new session with the current code. Guest tabs keep their text but cannot move it into a new session, because that would make the guest the creator of an unprotected copy.
- The link format does not change. Sessions created before this change have no creator, so everyone joins them as a guest.

## Capabilities

### New Capabilities

- `content-protection`: Restrictions on copying, printing, and saving the document, plus screen capture deterrence for every participant except the session creator.

### Modified Capabilities

- `live-sessions`: Adds recognition of the session creator by the browser that created the session.
- `collaborative-editing`: Limits creating a new session from an expired tab to the creator.

## Impact

- **Server**: The session service derives each session identifier from a secret creator key and stores the session under that identifier. `POST /api/sessions` returns the key in an `HttpOnly` cookie scoped to the session's API path. The WebSocket upgrade reads the cookie and reports the participant's role in the sync-complete frame. Older clients ignore that byte. The server gains the `sha2` dependency.
- **Client**: The connection reads the role, the session page shows it and offers recovery only to the creator, and a new protection feature handles guest restrictions, the capture shield, and the watermark.
- **Tests**: Rust unit tests and integration tests cover key verification, the cookie, and the reported role. Browser tests cover guest restrictions, the creator exemption, and creator-only recovery. The existing recovery test changes because guests no longer create new sessions.
- **Documentation**: The README describes content protection and its limits.
- **Deployment**: Deploy the API before the frontend. Until the API is updated, the new frontend treats every participant as a guest.
