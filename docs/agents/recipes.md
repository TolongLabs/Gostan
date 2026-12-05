# Swap Recipes

Tested ways to change the stack's defaults. Each one is a single command or a
short, fixed edit. Apply it without asking: the team's request is the approval.
After any recipe, run `bun run check`.

## Fonts

35 free Google Fonts (SIL Open Font License), self-hosted by `next/font`. Three
roles: body text (`sans`), headings (`--heading`) and code (`--mono`).

```shell
bun hack font list                                   # every font, current roles marked
bun hack font inter                                  # body and headings: Inter
bun hack font dm-sans --heading fraunces             # serif headings over a sans body
bun hack font geist --heading unbounded --mono jetbrains-mono
```

- The command rewrites `src/app/fonts.ts`. Never edit that file by hand; rerun
  the command.
- Categories: 20 sans, 7 serif, 2 display (headings only), 6 mono (code only).
  The command rejects a font in the wrong role.
- `type-heading-*` utilities and `h1`–`h3` use the heading font. Tailwind
  classes: `font-sans`, `font-heading`, `font-mono`.
- A font that is not in the catalog: add one line to `FONTS` in
  `scripts/hack/catalog.ts` with its `next/font/google` export name. Add
  `weights` only if `bun run typecheck` says the font needs them.

## Icons

Lucide is installed and is shadcn's icon set. Ten free sets are one command
away. Sets can be mixed.

```shell
bun hack icons list
bun hack icons phosphor        # installs it and points shadcn's iconLibrary at it
bun hack icons simple-icons    # brand logos (GitHub, Google, OpenAI) next to the main set
```

| Set            | Package                                          | License                              | shadcn |
| -------------- | ------------------------------------------------ | ------------------------------------ | ------ |
| `lucide`       | `lucide-react`                                   | ISC                                  | yes    |
| `tabler`       | `@tabler/icons-react`                            | MIT                                  | yes    |
| `phosphor`     | `@phosphor-icons/react`                          | MIT                                  | yes    |
| `hugeicons`    | `@hugeicons/react`, `@hugeicons/core-free-icons` | MIT (free set)                       | yes    |
| `remix`        | `@remixicon/react`                               | Remix Icon License 1.0               | yes    |
| `radix`        | `@radix-ui/react-icons`                          | MIT                                  | no     |
| `heroicons`    | `@heroicons/react`                               | MIT                                  | no     |
| `iconoir`      | `iconoir-react`                                  | MIT                                  | no     |
| `simple-icons` | `@icons-pack/react-simple-icons`                 | MIT, CC0 icons; logos are trademarks | no     |
| `react-icons`  | `react-icons`                                    | MIT; each bundled set has its own    | no     |

- The command prints a working import for the set. Size icons with
  `className="size-4"` and give an icon-only button an `aria-label`.
- Phosphor in a server component: import from `@phosphor-icons/react/dist/ssr`.
- shadcn components that are already added keep their old icons. Re-add one with
  `bun run ui:add <name> --overwrite` to switch it.

## Client-Side Data Fetching: TanStack Query

Default to server components and server actions (see `src/app/dashboard/`). Add
TanStack Query when a client component needs polling, caching across pages, or
optimistic updates.

1. `bun add @tanstack/react-query`
2. Create `src/components/query-provider.tsx`:

   ```tsx
   'use client'

   import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
   import { type ReactNode, useState } from 'react'

   export function QueryProvider({ children }: { children: ReactNode }) {
     // One client per browser tab; useState keeps it stable across re-renders.
     const [client] = useState(
       () =>
         new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } })
     )
     return (
       <QueryClientProvider client={client}>{children}</QueryClientProvider>
     )
   }
   ```

3. In `src/app/layout.tsx`, wrap the contents of `<ThemeProvider>` in
   `<QueryProvider>`.
4. Use it in a client component:

   ```tsx
   'use client'

   import { useQuery } from '@tanstack/react-query'

   export function HealthBadge() {
     const { data, isPending } = useQuery({
       queryKey: ['health'],
       queryFn: async () =>
         (await fetch('/api/health')).json() as Promise<{ ok: boolean }>
     })
     return <span>{isPending ? '…' : data?.ok ? 'API up' : 'API down'}</span>
   }
   ```

Mutations call a route handler or a server action from `useMutation`, then
`queryClient.invalidateQueries`.

## Remove What You Do Not Need

The notes example, the AI chat and social login each have a removal recipe in
[Project notes](notes.md#recipe-remove-what-you-do-not-need).

## Design Resources: TolongDesign

[TolongDesign](https://github.com/TolongLabs/TolongDesign) is a searchable
catalogue of 447 design resources, each with an agent-ready doc. The
`design-resources` skill drives it; the commands:

```shell
bun hack design install                                   # once per machine, before the event (about 1 MB)
bun hack design search "scroll animation" --section motion --paywall free --format card
bun hack design show motion/gsap
bun hack design save motion/gsap --brief "Pitch landing page" --name motion   # -> docs/sources/design/motion.md
bun hack design skill show pick-design-stack              # its guide for choosing a whole stack
```

Record each choice in [docs/DESIGN.md](../DESIGN.md).

Optional MCP server, for agents that prefer tools over shell commands (each
teammate opts in on their own machine):

```shell
claude mcp add tolongdesign -- tolongdesign mcp
codex mcp add tolongdesign -- tolongdesign mcp
```

## Other Frameworks

This template is Next.js (App Router) on React 19. It does not swap to React
Router or Vite in place: auth, routing, env and the e2e test depend on Next.js
APIs, and porting them costs hours. If a team needs another framework, start
from that framework's starter and copy these parts, which do not depend on
Next.js: `scripts/` (the `bun hack` CLI and the guard hook), `.codex/`,
`.claude/`, `.agents/`, `AGENTS.md`, `src/lib/ai.ts`, and the Drizzle setup in
`src/lib/db/`.
