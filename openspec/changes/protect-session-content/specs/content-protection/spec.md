# Session content protection

## Purpose

Let the session creator show code to guests while making it hard for guests to copy, print, or capture that code. Leaked screen captures should also be traceable to a participant.

## ADDED Requirements

### Requirement: Guests cannot copy the document text

For every participant except the session creator, the page **MUST NOT** put document text on the clipboard or into a drag operation. Blocked attempts leave the clipboard and the document unchanged. The page then explains that only the creator can copy the code. Guests **MUST** still be able to type, paste, and edit.

#### Scenario: A guest copies the whole document

- **WHEN** a guest selects all text and presses the copy shortcut, presses the cut shortcut, or presses the copy shortcut with an empty selection
- **THEN** the clipboard keeps its previous contents, the document stays unchanged, and the page explains that only the creator can copy the code

#### Scenario: A guest drags selected text

- **WHEN** a guest starts dragging selected text from the editor toward another application
- **THEN** no drag operation starts and the text stays in place

#### Scenario: A guest keeps editing

- **WHEN** a guest pastes text from another application and types a few characters
- **THEN** every participant sees the pasted and typed text in the shared document

### Requirement: Guests cannot print or save the page

For guests, the page **MUST** suppress the context menu, the print shortcut, and the save-page shortcut. Printed output **MUST NOT** contain the document text.

#### Scenario: A guest tries browser shortcuts

- **WHEN** a guest opens the context menu over the editor or presses the print or save-page shortcut
- **THEN** no menu or dialog opens and the page explains that only the creator can copy the code

#### Scenario: A guest prints from the browser menu

- **WHEN** a guest prints the session page through the browser's own menu
- **THEN** the printed page shows a notice instead of the code

### Requirement: Code is covered for guests while capture is likely

Browsers do not let a page block screenshots, screen recording, or screen sharing. For guests, the page **MUST** cover the code while the browser window is out of focus. It **MUST** also cover the code from the moment a known screenshot shortcut begins until the guest interacts with the page again. Covering **MUST** preserve the guest's text, selection, and keyboard focus.

#### Scenario: A guest switches to another application

- **WHEN** a guest's browser window loses focus, for example because they switch to a video call to share their screen
- **THEN** the code is covered by a notice, and it reappears as soon as the window regains focus

#### Scenario: A guest starts a screenshot shortcut

- **WHEN** a guest holds the modifier keys that begin a system screenshot shortcut, Command and Shift on macOS or Windows and Shift on Windows
- **THEN** the code is covered before the shortcut can complete and stays covered until the guest presses another key, clicks, or moves the pointer without those modifiers

#### Scenario: A guest presses Print Screen

- **WHEN** the page receives a Print Screen key press from a guest
- **THEN** the code is covered and the page replaces the clipboard contents with empty text so that a capture placed there cannot be pasted

### Requirement: Guest view carries a watermark

For guests, the page **MUST** overlay the editor with a repeating watermark. The watermark shows the participant label that others see next to the guest's cursor, an abbreviated session identifier, and the current date and time. The watermark **MUST NOT** interfere with typing, selection, or reading the code.

#### Scenario: A guest opens a session

- **WHEN** a guest opens a session link
- **THEN** a watermark with the guest's participant label, the session, and the current time appears over the code, and the guest can still click, select, and type through it

### Requirement: The creator works without restrictions

The session creator **MUST** be able to copy, cut, drag, print, and save the document. The creator **MUST** see the code without a watermark or a capture cover.

#### Scenario: The creator copies the document

- **WHEN** the creator selects all text and presses the copy shortcut
- **THEN** the clipboard contains the document text

#### Scenario: The creator switches to another application

- **WHEN** the creator's browser window loses focus or the creator holds a screenshot shortcut
- **THEN** the code stays visible without a watermark

### Requirement: Unconfirmed participants are treated as guests

The page **MUST** apply guest restrictions to every participant until the server confirms that the participant is the creator of the current session. If a later connection does not confirm the creator role, the restrictions **MUST** return.

#### Scenario: The creator secret disappears

- **WHEN** the creator's browser loses the creator secret, for example after cookies are cleared, and the tab reconnects
- **THEN** the tab applies guest restrictions from that connection onward
