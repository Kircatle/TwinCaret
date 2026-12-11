# Proposal

## Why

Contributors need a consistent language for requirements, source comments, and agent instructions.

## What Changes

- Use English for OpenSpec artifacts, code comments, and `AGENTS.md` files.
- Translate the live coding session artifacts and the root agent instructions. Preserve the requirements, scenarios, task status, and Git workflow.
- Translate the root README into English so contributors can run, deploy, and test TwinCaret using the same instructions.
- Clarify the authorship rule in the agent instructions. When a commit is pushed, GitHub should list exactly two authors, the current agent and the user who requested the work.

## Impact

Review the affected text and validate both OpenSpec changes. The application language is outside the scope of this documentation change.

## README acceptance scenario

- **WHEN** a contributor follows the English README to run the services, find the relevant source files, or run the tests
- **THEN** they can use the same commands, configuration values, links, and paths as in the original and find the same guidance on session expiration and offline recovery.
