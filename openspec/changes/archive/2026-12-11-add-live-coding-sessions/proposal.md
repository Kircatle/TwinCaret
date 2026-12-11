# Proposal

## Why

People working through code together need a shared editor they can open from a link and start typing in immediately. They should be able to keep typing during a brief network outage and rejoin an active session without manually copying their edits.

## What Changes

- The creator opens an empty document and copies its link. Anyone with the link can edit the same document without registering. The session has no fixed participant limit.
- Everyone edits the same plain text with line numbers and sees other participants' edits, cursors, and selections as they type. Language selection, syntax highlighting, and code execution are outside the scope of the editor.
- An open tab accepts input while offline and automatically merges edits when it reconnects. Unsynchronized edits stay in the tab's memory until it closes or reloads.
- Redis holds session state in memory. The link stays active while at least one participant is connected and expires 30 minutes after the last participant leaves.
- When the session expires, an open tab keeps its text editable. A participant can create a new session from that text and share its new link.

## Capabilities

### New Capabilities

- `live-sessions` covers session creation, access by link, isolation, and expiration.
- `collaborative-editing` covers concurrent typing, participant presence, merging offline edits, and carrying text into a new session.

### Modified Capabilities

## Impact

The project gains a JavaScript client, a Rust service with HTTP and WebSocket endpoints, and a dedicated in-memory Redis instance. This change introduces the first user-facing routes, the synchronization protocol, and tests of collaboration between independent browsers.
