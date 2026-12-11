# Temporary live coding sessions

## Purpose

Participants open a shared temporary document through a link and can return to it within 30 minutes after the last participant leaves.

## ADDED Requirements

### Requirement: Session creation and invitation by link

The home page **MUST** let a participant create a session with an empty document and copy its unique, unpredictable link. The link **MUST** grant everyone the same editing rights without requiring registration, a name, or the creator's approval.

#### Scenario: Joining from another browser

- **WHEN** the creator types a few lines and sends the link to someone visiting the site for the first time
- **THEN** the invitee sees those lines as soon as the connection opens and can edit them immediately

#### Scenario: The creator leaves

- **WHEN** the creator closes their tab while an invitee remains in the session
- **THEN** the invitee can continue editing and pass the same link to another participant

### Requirement: Shared access without a fixed participant limit

An active link **MUST** admit new editors regardless of how many participants are already connected. The product imposes no fixed number of seats per session.

#### Scenario: Another participant joins

- **WHEN** a new participant follows the link while several others are editing
- **THEN** they receive the current text and the same editing rights, and the existing editors continue to work

### Requirement: Session isolation

Each session link **MUST** have its own document and its own set of connected participants.

#### Scenario: Two simultaneous sessions

- **WHEN** users create two sessions and someone inserts text and moves their cursor in the first
- **THEN** only participants in the first session see that text and presence information

### Requirement: Session lifetime follows participant presence

A session **MUST** stay active while at least one participant is connected and remain available for 30 minutes after the last participant disconnects. A participant who returns before expiration cancels the countdown. Opening an expired or unknown link **MUST NOT** recreate a session with the same identifier.

#### Scenario: A connected participant pauses typing

- **WHEN** a participant stays connected for 35 minutes without typing and then shares the link
- **THEN** the next participant opens the same document

#### Scenario: A participant returns and leaves again

- **WHEN** everyone leaves, a participant returns after 29 minutes, and that participant later leaves last again
- **THEN** they see the previous text on return, and a new 30-minute countdown starts at their most recent departure

#### Scenario: Opening an old link

- **WHEN** a new tab opens the link at least 30 minutes after the last disconnection and nobody has returned in the meantime
- **THEN** the site reports that the session has ended, and the link can no longer retrieve or store the document

### Requirement: In-memory storage only

The server **MUST** keep session state exclusively in memory. If the cache loses all its contents, the server **MUST** treat all previous sessions as expired.

#### Scenario: The cache restarts empty

- **WHEN** the cache starts empty and a client reconnects using a link from before the restart
- **THEN** the server reports that the session has ended, even if the open tab offers a copy of the document
