# RentaKo

Online booking for car rental shops in the Philippines.
The spec, build plan, design and the guide for going online are in `docs/`.

## Run it on this PC

Double-click `Start RentaKo.cmd`. It needs Node.js (22.18 or newer) and Docker Desktop.

| What | Where |
|---|---|
| RentaKo | http://localhost:3000 |
| Test emails (nothing is really sent) | http://127.0.0.1:54324 |
| Pretend payment page for plans (no real money) | Opens by itself when you pay for a plan |

A new computer is explained in `docs/LAPTOP.md`, with a ready prompt for Claude. The first start there takes a while. It downloads what it needs and makes `.env.local` by itself.

Without the start file (such as on a Mac), run these: `npm install`, `npm run db:start`, `npm run db:update`, `node tools/first-start.mjs`, then `node tools/pretend-paymongo.mjs` and `npm run dev` next to each other.

## Two computers

The code and the docs are on GitHub. The local database is not: each computer has its own test shops and accounts, and its own `.env.local`.

Before you start: `git pull`. When you stop: commit and `git push`.

## Check the code

| Command | What it does |
|---|---|
| `npm test` | Database tests: double booking, each shop sees only its own data, private files, what plans cost. The database must be running |
| `npm run lint` and `npm run types` | Code checks |
| `npm run build` | Full build, same as online |
| `npm run db:update` | Adds new database changes and keeps the data. `Start RentaKo.cmd` does this by itself |
| `npm run db:reset` | Empties the local database and rebuilds it. Deletes local accounts |
| `npm run db:types` | Run after changing a table |

## Who is the RentaKo admin

The RentaKo admin sees all shops and can change their plans. Double-click `Make RentaKo admin.cmd` and type the email of an account that already exists. Then log in and open More > RentaKo admin, or `/admin`.

The first time, that account has to connect a phone: an app such as Google Authenticator then shows a new 6-number code every 30 seconds.

New phone, or lost it? Double-click `Make RentaKo admin.cmd` again and answer yes.

To take the right away again: `node tools/make-admin.mjs the@email.com remove`

## Deleted every day

`/api/daily` deletes old ID photos, shops that closed 90 days ago, and logins nobody uses. Online it runs by itself (`vercel.json`). On this PC it doesn't.

## Going online

The owner's part is in `docs/RENTAKO_GO_LIVE.md`.

1. Accounts needed: GitHub (done, public by the owner's choice), Supabase Pro in Singapore, Vercel Pro.
2. Database: `npx supabase link`, then `npx supabase db push`.
3. Login settings: copy the `auth` part of `supabase/config.jsonc` to the online project (password rule, email confirmation, two-step codes with an app, both email templates). Set the site address to the real one.
   - Under Authentication > Rate Limits, turn on **IP address forwarding**. Without it, one person guessing passwords can lock out everybody. It needs the new `sb_secret_...` key, not the old service role key.
4. Email: Supabase's own sender only sends 2 emails an hour, and only to your own team. Connect a real email sender (SMTP) before launch.
5. Vercel: add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET` (a new long random text) and `SITE_URL` (the real address) under Environment Variables. Never put keys in the code.
6. PayMongo, so shops can pay for their plan. GCash, Maya and cards need a registered business, such as a DTI sole proprietorship.
   - In Vercel, add `PAYMONGO_SECRET_KEY`. Leave out `PAYMONGO_API_URL`: that one is only for the pretend page.
   - In PayMongo, make a webhook to `https://<the real address>/api/paymongo` for the event `checkout_session.payment.paid`. Put its secret in `PAYMONGO_WEBHOOK_SECRET`.
   - First use the test keys (`sk_test_...`) and pay once with a test card. Then switch both to the live ones.
   - `PAYMENT TO CHECK BY HAND` in the Vercel log means money came in that doesn't match a bill.
7. RentaKo admin: sign up on the real site, then run this once in Supabase under SQL Editor, with your own email:
   `insert into public.super_admins (user_id) select id from auth.users where email = 'you@example.com';`
   - Open `/admin` right away and connect the phone. Then fill in "How people reach you".
   - Lost phone: `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'you@example.com');`
8. Check `/api/daily`: in Vercel under Cron Jobs, press Run, and see that the log says "Daily clean-up".
9. Do the full sign up, log out and password reset test on a phone.
