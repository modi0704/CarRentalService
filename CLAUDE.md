# RentaKo

Online booking for car rental shops in the Philippines. Each shop gets a booking page and a dashboard, and pays RentaKo by the number of cars.

@AGENTS.md

## Read first

- `docs/RENTAKO_SPEC.md`: the source of truth. Its decisions are locked. Don't re-open them unless the owner asks.
- `docs/RENTAKO_BUILD_PLAN.md`: which phase is where, and how each one was built.
- `docs/RENTAKO_DESIGN.md`: the approved look. Only use its colors, sizes and icons.
- `docs/RENTAKO_GO_LIVE.md`: the owner's list for going online.
- `README.md`: how to run, check and publish it.

## The owner

- Not a developer. Claude writes the code and does the testing.
- Keep answers short, direct and simple. Details go in files, not in chat.
- Before a big decision that isn't in the spec, ask a short multiple-choice question.
- A next phase starts only when the owner says so. `[/]` in the build plan means started, `[x]` only after the owner confirms.
- Claude can't create accounts. The owner types passwords and keys, never in chat.

## How it should look and read

- Phone first, then PC. Check 360 px and 1280 px wide.
- Plain, simple English without jargon. Dates like "Nov 17, 2026", pesos, Manila time.
- Uncluttered, and it must not look AI-made. GCash is for ideas only, never copy its branding.

## Rules in the code

- Row Level Security on every table. Double booking, car limits and plan features are blocked in the database, not only on the screen.
- IDs and receipts stay private and open only with short links.
- The secret key is only for what our own server checked itself (see `src/lib/supabase/admin.ts`).
- Keys live in `.env.local`, which never goes to GitHub.
- Never run `npm run db:reset` without asking: it deletes the local test shops and accounts.

## Testing

- Test each phase from start to finish in the browser, at phone and PC size, and report in a few lines.
- Use throwaway `@example.test` accounts and shops. Remove only those afterwards, never the owner's own.
- Run `npm test`, `npm run types`, `npm run lint` and `npm run build` before a commit.

## Two computers

- The GitHub project is **public** (the owner's choice). Never commit keys, passwords, real names, numbers, emails, IDs, receipts or a copy of the database. Check this before every push.
- The owner works on a PC and a laptop, through GitHub. Run `git pull` before starting, and commit and push when a piece of work is done.
- Each computer has its own local database, so test shops and accounts differ.
- On a new computer, follow `docs/LAPTOP.md`. The Git name there is "RentaKo" and the email "dev@rentako.test", so the owner's own email doesn't show.
- Before the owner changes computers, write in `docs/RENTAKO_BUILD_PLAN.md` where the work stopped.
