# Agent Skills

Skills are instruction packs an agent loads when a task matches their
description. They live in `.agents/skills/` (read by Codex and other agents).
`.claude/skills/` holds symlinks to the same folders for Claude Code.

The set matches the m1kuorg projects (`rgod`, `qnx`) plus the hackathon skills
of this template. Hackathon mode in `AGENTS.md` still applies: skills do not
stop to ask questions, except the interview skills below when a human names
them.

## Which Skill First

| Task                                        | Skill                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------- |
| Pick or score an idea before hacking starts | `hackathon-idea-generator`, then `hackathon-idea-scoring`             |
| A plan grows past the hours left            | `hackathon-scope-cutter`                                              |
| Find the moment judges will remember        | `hackathon-wow-detector`                                              |
| Write the demo script or pitch              | `hackathon-demo-script`                                               |
| Attack the pitch before judging             | `hackathon-judge-simulator`                                           |
| Background for the hackathon skills         | `hackathon-shared-resources`                                          |
| Turn an idea into a spec, then tickets      | `to-spec`, then `to-tickets`                                          |
| Build from a spec or a ticket               | `implement-spec`, `implement`                                         |
| New behaviour with a clear test             | `tdd`                                                                 |
| Bug, failing test, slow path                | `diagnosing-bugs`, `systematic-debugging`                             |
| Several independent tasks at once           | `dispatching-parallel-agents`                                         |
| Review a change before pushing              | `code-review`                                                         |
| Write the pull request body                 | `pr`                                                                  |
| About to say "done"                         | `verification-before-completion`                                      |
| Questions about the codebase's structure    | `graphify` (needs the `graphify` CLI)                                 |
| Module boundaries, naming, domain language  | `codebase-design`, `domain-modeling`, `improve-codebase-architecture` |
| Pick a library, font, icon set, motion, 3D  | `design-resources` (`bun hack design`)                                |
| A page, layout or visual change             | `design-taste-frontend`, `impeccable`, `web-design-guidelines`        |
| shadcn/ui components and presets            | `shadcn`                                                              |
| Two teammates' changes conflict             | `resolving-merge-conflicts`                                           |
| Questions with sources                      | `research`                                                            |
| A throwaway spike to answer one question    | `prototype`                                                           |
| Hand work to the next session or teammate   | `handoff`                                                             |
| Sort incoming issues                        | `triage`, `wayfinder`                                                 |
| Docs for agents (`AGENTS.md`, skills)       | `writing-for-agents`                                                  |

Visual direction skills: `high-end-visual-design`, `minimalist-ui`,
`redesign-existing-projects`, `build-awwwards-quality-sites`, `image-to-code`,
`imagegen-frontend-web`, `brandkit`. Where they disagree with
[Vercel's web interface guidelines](https://vercel.com/design/guidelines), the
guidelines win.

## Optional Large Skills

`design-taste-frontend` (about 35 MB of photos, 3D renders and layouts) and
`archify` with `archify-review` (about 23 MB) live in the template but are
optional in a new repo. `bun hack new` asks about them; `bun hack skills` shows
what is installed and `bun hack skills add <id>` adds one later. A skill over 5
MB must be listed in `OPTIONAL_SKILLS` in `scripts/hack/catalog.ts`; a unit test
enforces it.

## Interview Skills: Only When a Human Asks

`grill-me`, `grill-with-docs`, `grilling`, `to-questionnaire`, `wizard` and
`teach` exist to ask the human questions. Run them only when a person names
them, for example "grill me on this plan" before hacking starts. `ask-matt`,
`wait-what`, `retro` and `setup-matt-pocock-skills` are also for humans to call
by name.

## Sources

- `hackathon-*` and `design-resources`: local to this template. They read the
  event facts from `docs/BRIEF.md` when it exists, so they work for any event.
- `graphify` and `impeccable`: local copies from the m1kuorg projects.
  `impeccable` downloads helper binaries into `scripts/bin/` on first use; that
  folder is gitignored.
- Everything else is pinned in `skills-lock.json` from
  [mattpocock/skills](https://www.skills.sh/mattpocock/skills),
  [obra/superpowers](https://www.skills.sh/obra/superpowers),
  [leonxlnx/taste-skill](https://www.skills.sh/leonxlnx/taste-skill),
  [shadcn-ui/ui](https://ui.shadcn.com),
  [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) and
  [mengto/skills](https://github.com/mengto/skills).

## Add or Update a Skill

```shell
bunx skills add <owner>/<repo> --skill <name>
```

The command updates `skills-lock.json`. Commit the lock file and the skill
folder together. Add the symlink for Claude Code:
`ln -s ../../.agents/skills/<name> .claude/skills/<name>`.

Do not reinstall a whole collection: `bunx skills add obra/superpowers` brings
back `brainstorming` and `using-superpowers`, which make every task start with
questions.
