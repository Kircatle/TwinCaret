# collaborative-editing Specification

## Purpose

Participants can keep typing in an open document over an unstable connection and see the shared result after synchronizing with an active session.

## Requirements

### Requirement: One document with line numbers

The editor **MUST** display one plain-text document with line numbers starting at one. The numbers follow the line breaks in the document. Language selection, syntax highlighting, and code execution are outside the MVP.

#### Scenario: Pasting multiple lines of code

- **WHEN** a participant pastes three indented lines into an empty document
- **THEN** the editor displays line numbers 1, 2, and 3, and copying the text preserves indentation and line breaks without including the numbers

### Requirement: Concurrent editing

The editor **MUST** apply local input immediately, automatically send edits to connected participants, and bring all replicas to the same text. It **MUST** preserve concurrent insertions, including insertions at the same position.

#### Scenario: Two writers and an observer

- **WHEN** two participants insert different fragments at the same position before either receives the other's edit, and a third participant has the document open
- **THEN** all three see identical text containing each fragment exactly once, without reloading the page or saving manually

#### Scenario: An edit arrives while a participant is joining

- **WHEN** a new participant opens the document while a connected participant is typing
- **THEN** the newcomer receives the original text and the edits made while connecting, with each fragment appearing exactly once

### Requirement: Remote cursors and selections

Connected participants **MUST** see each other's colored cursors and current selections at the corresponding positions in the shared text. A participant's cursor and selection **MUST** disappear once their disconnection is detected.

#### Scenario: Text changes before a selection

- **WHEN** one participant selects a word and another inserts a line before it
- **THEN** the same word remains selected in both editors, and the second participant sees the selection in the first participant's color

#### Scenario: A participant moves the cursor and leaves

- **WHEN** a participant moves their cursor without typing and then closes the tab
- **THEN** the others see the cursor at its new position, and the marker disappears once the disconnection is detected

### Requirement: Offline input and automatic merging

An open editor **MUST** accept and display local edits during a network outage and while reconnecting. The tab **MUST** keep those edits in memory and automatically merge them with other participants' edits when it rejoins an active session. The interface **MUST** show the connection status.

#### Scenario: A disconnected participant and a connected participant both edit

- **WHEN** one participant loses connectivity and keeps editing offline and while reconnecting, and another edits the same document online
- **THEN** after synchronization both tabs show identical text containing both participants' insertions and agree on the result of deletions

#### Scenario: Redelivery after a disconnection

- **WHEN** the connection drops after a tab sends an insertion but before the tab learns the outcome, and the tab synchronizes again
- **THEN** the insertion appears exactly once in the shared text

#### Scenario: Reloading loses the local draft

- **WHEN** a participant edits offline, reloads before sending the edits, and reopens the active session online
- **THEN** they receive the current session state, and edits held only in the previous tab's memory are lost

### Requirement: Continuing after session expiration

If the server reports that the session has ended during reconnection, the open tab **MUST** retain its text and keep accepting input. The participant **MUST** be able to explicitly create a new session with that code and obtain a new link.

#### Scenario: Recovery from an open tab

- **WHEN** the session expires, a participant reconnects, finishes typing a line, and chooses to create a new session with the current code
- **THEN** the new session opens with the tab's text, including the last line, and an invitee sees that text through the new link. The old link remains expired.

#### Scenario: Two tabs with different offline edits

- **WHEN** participants in two such tabs independently create sessions after their shared session expires
- **THEN** each receives a distinct new link with their own text, and the separate sessions do not merge automatically

#### Scenario: Temporary server unavailability

- **WHEN** a tab encounters a temporary connection error without confirmation that the session has expired
- **THEN** the editor keeps accepting input, and the tab retains local edits and retries the original session
