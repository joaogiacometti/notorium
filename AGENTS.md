# Notorium Agent Guide

Keep only project-specific decisions and recurring gotchas here. Do not add code
inventories, generic style advice, or copies of rules already enforced by checks.

## Commands

Use npm with Node.js 26.

| Task             | Command                                         |
| ---------------- | ----------------------------------------------- |
| Develop          | `npm run dev`                                   |
| One test file    | `npm run test -- src/path/to/file.test.tsx`     |
| All unit tests   | `npm run test`                                  |
| Lint / types     | `npm run lint` / `npm run typecheck`            |
| Size / dead code | `npm run check:size` / `npm run check:deadcode` |

For isolated E2E services and migrations, follow [Development](docs/setup/development.md).

## Read When Relevant

- Before structural or cross-boundary changes: [Architecture](docs/architecture.md).
- Before UI changes, read [DESIGN.md](DESIGN.md). Reuse its primitives and
  semantic tokens. Apply [what makes studying pleasant](DESIGN.md#what-makes-studying-pleasant)
  when reviewing the affected flow, including empty and recovery states.
- Before auth, scheduling, deletion, or proposal-lifecycle changes: [Behavior Contracts](docs/behavior-contracts.md).

## Documentation

- Document only what outlasts individual features: core concepts, setup, boundaries,
  and cross-feature decisions. Sub-features and fixes don't belong in docs; tests,
  schemas, constants, and production prompts own that detail.
- A feature change edits a doc only when it changes a rule other features must
  follow. Describing what the feature does is not a reason, in DESIGN.md included.
- When a change removes or replaces one of those (say, folders or how they work),
  update its owning doc in the same change and delete what is no longer true.
- Research and search findings live outside the repo (chat or `/tmp`), never as
  project files.

## Server Boundaries

- Client reads use `src/lib/read-api/*`; new JSON read routes use `runUserReadRoute`.
  Server Components read feature queries directly. Reads must not create or repair rows.
- Client writes use Server Actions. Exceptions are the image-upload route and AI
  routes: extend chat and its one-shot intents through `/api/assistant/chat`; an AI
  task that writes its result gets a feature route (like `/api/quizzes/generate`)
  using `src/lib/ai/*` for provider access and settings.
- Use approved-session auth helpers and scope user-owned operations by `userId`.
  UI visibility is not authorization. Use shared Zod schemas and typed results;
  construct client-safe failures with `actionError()`, never raw provider/DB errors.
- Revalidate through `src/lib/server/revalidate-views.ts`. Folder, document-count,
  and flashcard changes refresh the app shell; review grades/undo refresh on exit.
- Share client query keys/options and mutation invalidation through
  `src/lib/client-cache/*`; keep UI state local and server revalidation separate.
- Client reads need an error path: query error state or a caught failure with retry/toast.
- Write cookies through Server Actions, not `document.cookie`.

## Tests and UI Gotchas

- Each test guards a behavior someone relies on: a contract, a boundary, or a fixed
  bug. Assert what users or callers observe (text, roles, results, stored data), never
  CSS strings, prompt wording, or implementation call order.
- Cover each behavior once, at the lowest layer that can show it: unit tests for
  logic and components; Playwright for critical workflows and what only a real
  browser shows (routing, cookies, layout); evals for what only the model decides.
- Add regression tests for bugs; prefer failing-first for behavior changes.
- Evals check the basics of each Behavior Contracts rule, one or two cases loose
  enough to survive model changes. Read [the eval runner](evals/run-evals.ts) first.
- Client behavior tests must use `.test.tsx`: those run in jsdom with React Compiler.
  `.test.ts` runs uncompiled in Node; DOM-only helpers can opt into jsdom by docblock.
  Use named fakes for external I/O. Do not add another DOM library.
- React Compiler is enabled. Avoid manual memoization unless correctness requires it;
  explain the exception.
- Shortcut changes must update `src/lib/shortcuts/registry.ts` and its tests.
- Layered `Esc` dismissal uses `useEscapeLayer` (`src/lib/shortcuts/escape-layer.ts`,
  tiers `selection` → `mode` → `view`) so nested overlays, selections, and modes
  unwind one layer at a time.
- Overriding a primitive's or container's class needs its variants too:
  `bg-transparent` leaves Input's `dark:bg-input/30`, `px-0` leaves `sm:px-6`.

## Database and Release Safety

- Keep `src/db/schema.ts` together; it is intentionally exempt from the size guard.
- Never hand-edit `drizzle/*.sql` or `drizzle/meta/*`. Schema changes need
  `npm run db:generate` and `npm run db:migrate`; preserve production compatibility.
- Before committing or pushing schema/migration changes, ask whether to generate
  and include migrations and whether production rows need cleanup or backfill.
  A push to `main` touching schema/migrations triggers production migration.
- Keep secrets server-only and out of client results, exports, logs, and fixtures.
  Stored secrets must be encrypted; exports exclude auth/session/account tables.

## AI Changes

- Keep prompts and tool/schema descriptions general. Never put fixture material,
  debugging conversations, or canned study examples into production model requests.
- The system prompt holds only what every turn needs (scope, style, conduct). How
  and when to use a tool goes in its description; rules only some tasks need go
  in a guide loaded on demand (`loadGuide`).
- Fix a reported model failure as a class: name the pattern, then write its rule and
  evals with invented material, never the user's own conversation or data.
- Dynamic context comes only from the current user's request, conversation, settings,
  folders, active material, and authorized results. Audit actual model-visible
  messages and schemas; comments and test helpers must not become model context.

## Automated Guards

- Do not weaken Biome boundaries, size limits, or Knip checks to pass a change.
- Remove orphaned code/dependencies instead of adding ignores; justify verified false positives.
- Run checks relevant to the change; report what ran and anything left unverified.

## Commits

- `main` is protected: work on a branch and land it through a pull request that
  passes Checks and E2E. Pushing to `main` is rejected.
- Commit only when asked, using Conventional Commits.
- Stage only the requested work; never discard unrelated edits.
- Report the commit hash and remaining worktree changes.
