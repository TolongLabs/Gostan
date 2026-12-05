# Issue and Pull Request Workflow

GitHub issues are the work tracker. Use the `gh` CLI from the target repository.

## Claim Work

1. Read open and closed issues and PRs before creating anything:
   `gh issue list --state all`, `gh pr list --state all`. Search by topic. Reuse
   a matching issue; link overlapping decisions.
2. Create a bounded issue with outcome, acceptance criteria, owned files,
   dependencies and milestone. Use a conventional title, e.g.
   `feat: add a replay control` or `fix: prevent duplicate submissions`.
3. Claim with `gh issue edit <number> --add-assignee @me` before editing. One
   accountable GitHub user owns the issue and its PR. Assign only yourself or a
   teammate who has agreed. People are the accountable owners of agent work.
4. Create the issue branch from current `origin/main`, e.g.
   `feat/42-replay-control`. Put each parallel task in its own worktree; agree
   shared types and file ownership. Coordinate any shared-file edit with its
   owner.

## Publish and Merge

From the feature worktree, commit small changes and publish a checkpoint:

```bash
bun hack ship "feat: add replay control"
gh pr create --draft --base main --title "feat: add replay control" \
  --body-file /tmp/pr-body.md --assignee @me
```

Fill the PR template in the body file, including `Closes #42` (or `Refs #42` for
a partial PR). Check that the issue and milestone belong to the target
repository. Open the draft as soon as the branch has a meaningful commit.

Before merging:

1. Merge current `origin/main` into the feature worktree; resolve conflicts with
   the file owners. Re-run checks on the resulting commit.
2. Run `bun run check`; for page changes also run `bun run test:e2e`. Inspect
   the complete PR diff. Record exact results and gaps, plus UI screenshots when
   relevant. `ship --fast` is a checkpoint only.
3. Mark ready (`gh pr ready <number>`) and inspect `gh pr checks <number>`. A
   failing check must be fixed; if hosted checks cannot run, report the blocker
   and local evidence before merge.
4. The owner may self-merge verified, in-scope work using
   `gh pr merge <number> --squash`. No second-person approval is routinely
   required. Escalate event-rule, scope, shared-file and irreversible changes
   per `AGENTS.md`.
5. Confirm the PR is merged, the closing issue is closed, and the merge SHA is
   reachable from `main`. Update the local main with `git pull --ff-only` when
   its checkout is clean. Never force-push or discard another worktree.

## Triage

Apply a readiness, priority and type label using
[the triage labels](triage-labels.md). Keep the issue open until its acceptance
criteria are verified.

## Milestones and Releases

- Attach each planned issue and PR to its deadline milestone. GitHub milestone
  dates are day-level; the description records the exact MYT deadline.
- Use the deadline milestone's issue list to track unresolved work. The
  accountable owner closes the milestone only once the gate is verified.
- Tags identify checkpoints, not feature branches. Use immutable, annotated tags
  on merged, verified main; document what is included and any known gaps. Never
  move a published tag.
- The freeze operator runs `bun hack freeze` at the authorized code freeze. It
  refuses unmerged or dirty main and never pushes main. Use the resulting
  `code-freeze` tag for submission.
- A release (e.g. `v0.1.0`) is optional and uses release notes linked to merged
  PRs. Publish only with explicit authorization in the intended repository.
