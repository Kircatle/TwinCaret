# Working on TwinCaret

These instructions apply throughout the project. Write all OpenSpec artifacts, code comments, and `AGENTS.md` files in English.

## Work through OpenSpec

1. Use OpenSpec for every change to code, tests, configuration, or documentation. Read the relevant specifications in `openspec/specs/` and find the active change in `openspec/changes/`. If none covers the request, create one using the project's schema.
2. Before implementation, document the expected outcome and an acceptance scenario in the change specification. List the work in `tasks.md`. Reuse existing requirements and tasks when they cover the request. If a requirement changes, update the specification first.
3. Work from `tasks.md`. Mark a task complete after verifying its acceptance scenario. Before committing, run `openspec validate <change-id> --strict` and the checks relevant to the change.

## Commit authorship and push

1. Commit each completed logical change together with its OpenSpec artifacts. Review the staged diff before committing.
2. Set both the Git author and committer to the current agent. Use the name and email associated with the agent's GitHub account. When commit signing is configured, sign with a key linked to that account.
3. Ensure GitHub lists the current agent and the user who requested the work as the only two authors of every commit.
4. Push the working branch with `git push` using the current agent's GitHub account. Verify that the push succeeds.
