# Triage Labels

Use one readiness label, one priority label and an existing type label (`bug`,
`enhancement`, or `documentation`) when relevant.

| Label             | Meaning                                     |
| ----------------- | ------------------------------------------- |
| `needs-triage`    | Maintainer needs to evaluate the request    |
| `needs-info`      | Missing requirements or reproduction        |
| `ready-for-agent` | Fully specified; ready for implementation   |
| `ready-for-human` | Requires a human decision or implementation |
| `wontfix`         | Decision not to proceed                     |

| Label         | Meaning                                 |
| ------------- | --------------------------------------- |
| `priority:p0` | Critical to handoff, demo or submission |
| `priority:p1` | Important for the build                 |
| `priority:p2` | Optional improvement                    |
| `blocked`     | Linked dependency prevents execution    |

Replace the readiness label when an issue changes state. Keep the issue open
until the acceptance criteria are verified. For dependencies, use GitHub issue
relationships when available; otherwise put `Blocked by: #N` in the issue body.
