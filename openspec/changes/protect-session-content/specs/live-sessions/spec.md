# Temporary live coding sessions

## ADDED Requirements

### Requirement: Creator recognition

The browser that creates a session **MUST** be recognized as its creator whenever it connects to that session, including from other tabs and after a reload. Everyone who opens the link in another browser **MUST** join as a guest. The link **MUST NOT** contain the creator's secret, and the server **MUST NOT** grant the creator role without that secret.

#### Scenario: The creator reloads and opens another tab

- **WHEN** the creator reloads the session page and opens the same link in a second tab of the same browser
- **THEN** both tabs are recognized as the creator

#### Scenario: The link is opened in another browser

- **WHEN** someone opens the session link in a browser other than the one that created the session
- **THEN** they join as a guest with the same editing rights

#### Scenario: A guest presents a forged secret

- **WHEN** a client connects with a made-up creator secret or with the creator secret of a different session
- **THEN** the server treats it as a guest
