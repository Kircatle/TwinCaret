# Collaborative editing

## MODIFIED Requirements

### Requirement: One document with line numbers

The editor **MUST** display one plain-text document with line numbers starting at one. The numbers follow the line breaks in the document. Language selection, syntax highlighting, and code execution are outside the MVP.

#### Scenario: Pasting multiple lines of code

- **WHEN** the session creator pastes three indented lines into an empty document
- **THEN** the editor displays line numbers 1, 2, and 3, and copying the text preserves indentation and line breaks without including the numbers

### Requirement: Continuing after session expiration

If the server reports that the session has ended during reconnection, the open tab **MUST** retain its text and keep accepting input. The session creator **MUST** be able to explicitly create a new session with that code, obtain a new link, and become the creator of the new session. A guest's tab **MUST NOT** offer to create a session with the code.

#### Scenario: Recovery from an open tab

- **WHEN** the session expires, the creator reconnects, finishes typing a line, and chooses to create a new session with the current code
- **THEN** the new session opens with the tab's text, including the last line, and the tab remains the creator. An invitee sees that text through the new link. The old link remains expired.

#### Scenario: Two tabs with different offline edits

- **WHEN** the creator has the session open in two tabs, edits each tab offline, and creates a new session from each tab after the shared session expires
- **THEN** each tab receives a distinct new link with its own text, and the separate sessions do not merge automatically

#### Scenario: A guest's tab after expiration

- **WHEN** the session expires while a guest has it open
- **THEN** the guest's tab keeps the text under the guest restrictions and accepts input but offers no action that creates a session with that text

#### Scenario: Temporary server unavailability

- **WHEN** a tab encounters a temporary connection error without confirmation that the session has expired
- **THEN** the editor keeps accepting input, and the tab retains local edits and retries the original session
