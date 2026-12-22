# Notorium

Notorium is a self-hosted study app. Keep notes, PDFs and EPUBs together by
subject, turn the ideas you want to remember into flashcards, and practice
with quizzes based on your own material.

## How studying works

- **Collect.** Each account has a private workspace with nested folders.
  Open the app to resume your last document or visit Home to start something new.
- **Connect.** Draw a concept map: place ideas on a canvas and say how each one
  relates to the next. Building it yourself, from memory, is the point.
- **Practice.** Try to recall a card before revealing its answer. Spaced
  repetition schedules the next review. Home shows your review activity
  for the past 7 days or 4 weeks. Quiz attempts are temporary, so practice
  missed questions before leaving the results.
- **Ask for help.** The optional assistant can explain material and propose
  edits or flashcards. You decide what to apply. AI requests send relevant
  content to the configured provider. See [architecture](./docs/architecture.md)
  for details.

## Design approach

Studying should feel pleasant from the first note to the last review.
Give people a clear next step, room to concentrate and feedback about work
they actually did. Keep playful touches at natural pauses. See the
[design guide](./DESIGN.md) for how this applies across the app.

## Run locally

You'll need Node.js 26, npm, and Docker Compose.

```bash
npm install
cp .env.example .env
```

Generate an auth secret.

```bash
openssl rand -hex 32
```

Set `BETTER_AUTH_SECRET` in `.env` to the result. The other placeholders
let the app start. Set real credentials for AI or uploads if you plan
to use those features. Start the database and the app.

```bash
docker compose -f compose.dev.yml up -d
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign up. The first account
becomes the administrator and can approve later users from **Account →
Admin panel**.

Stop the app with Ctrl+C. To stop PostgreSQL, run
`docker compose -f compose.dev.yml down`.

## Documentation

- [Run tests and database migrations](./docs/setup/development.md)
- [Configure authentication protection on Vercel](./docs/setup/deployment.md)
- [Understand the architecture](./docs/architecture.md)
- [UI design conventions](./DESIGN.md)
- [Behavior contracts and known verification gaps](./docs/behavior-contracts.md)
- [Contributor and agent rules](./AGENTS.md)

## License

MIT.
