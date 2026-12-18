# Development

Use Node.js 26 and npm. Docker Compose runs the local database and Redis services.

## Checks and Migrations

See [package.json](../../package.json) for the complete command list.

| Command                  | Purpose                                  |
| ------------------------ | ---------------------------------------- |
| `npm run test`           | Vitest suite                             |
| `npm run test:coverage`  | Tests with a coverage report             |
| `npm run lint`           | Biome and architecture boundaries        |
| `npm run typecheck`      | TypeScript checks                        |
| `npm run check:size`     | Source and test size guard               |
| `npm run check:deadcode` | Unused files and dependencies            |
| `npm run db:generate`    | Generate migrations after schema changes |
| `npm run db:migrate`     | Apply migrations                         |

After prompt, tool or model changes, `npm run eval` runs paid checks against the
model in `.env` (three trials per case by default, set with `EVAL_TRIALS`).
Transcripts go to `evals/transcripts/`. The [AI Evals workflow](../../.github/workflows/evals.yml)
reports scores without blocking merges when model-visible code changes on `main`.

Never hand-edit generated migrations. Before committing a schema change, agree on migration generation and any production cleanup or backfill; pushing schema or migration changes to `main` triggers production migration.

Lefthook installs on `npm install`. It checks staged files before commits and runs lint, type checks, tests, size, and dead-code checks before pushes. `main` accepts changes only through pull requests that pass the Checks and E2E workflows; scheduled operations run in deployment repositories.

## Isolated E2E Tests

Playwright uses PostgreSQL and Redis from `compose.test.yml`, separate from local development. [`.env.test.example`](../../.env.test.example) defines the isolated service ports and app URL.

Playwright configures local email and media fixtures under `test-results/` instead of calling Resend or Vercel Blob. Never set `NOTORIUM_EMAIL_FIXTURE_*` or `NOTORIUM_MEDIA_STORAGE_FIXTURE_DIR` on a deployment.

```bash
cp .env.test.example .env.test
npx playwright install chromium   # once
npm run test:e2e:infra:up
npm run test:e2e:migrate
npm run test:e2e
npm run test:e2e:infra:down
```

The final command removes the isolated test services and their volumes.
