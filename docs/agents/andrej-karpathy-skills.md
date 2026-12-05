<!-- andrej-karpathy-skills -->

# Andrej Karpathy Skills

Behavioral guidelines to reduce common LLM coding mistakes. Merge with
project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial
tasks, use judgment.

**In this repository, "ask" means: state the assumption in your reply and
proceed.** Stop for an answer only in the six cases listed under "Hackathon
mode" in `AGENTS.md`.

## 1. Think Before Coding

**Don't Hide Assumptions. Surface Tradeoffs.**

Before Implementing:

- State your assumptions explicitly, then proceed on them.
- If multiple interpretations exist, pick the one most likely to help the demo
  and name it in one line.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, name what is unclear and the assumption you chose.
  Stop only for the six cases in `AGENTS.md`.

## 2. Simplicity First

**Minimum Code That Solves the Problem. Nothing Speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes,
simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When Editing Existing Code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When Your Changes Create Orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define Success Criteria. Loop Until Verified.**

Transform Tasks Into Verifiable Goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For Multi-Step Tasks, State a Brief Plan:

```text
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it
work") require constant clarification.

---

**These Guidelines Are Working If:** fewer unnecessary changes in diffs, fewer
rewrites due to overcomplication, and assumptions are stated before
implementation rather than discovered after mistakes.

<!-- andrej-karpathy-skills -->
