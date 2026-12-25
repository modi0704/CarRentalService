# RentaKo

Online booking for car rental shops in the Philippines.
The spec, build plan and design are in the folder above this one.

## Run it on this PC

Double-click `Start RentaKo.cmd`. It needs Node.js and Docker Desktop.

| What | Where |
|---|---|
| RentaKo | http://localhost:3000 |
| Test emails (nothing is really sent) | http://127.0.0.1:54324 |
| Pretend payment page for plans (no real money) | Opens by itself when you pay for a plan |

On a new PC, first run `npm install`, copy `.env.example` to `.env.local`, and fill in the two keys shown by `npx supabase status` (publishable and secret).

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

To take the right away again: `node tools/make-admin.mjs the@email.com remove`

## Going online

1. Accounts needed: GitHub, Supabase, Vercel.
2. Database: `npx supabase link`, then `npx supabase db push`.
3. Login settings: copy the `auth` part of `supabase/config.jsonc` to the online project (password rule, email confirmation, both email templates). Set the site address to the real one.
4. Email: Supabase's own sender only allows a few emails per hour. Connect a real email sender before launch.
5. Vercel: add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `SITE_URL` (the real address) under Environment Variables. Never put keys in the code.
6. PayMongo, so shops can pay for their plan. GCash, Maya and cards need a registered business, such as a DTI sole proprietorship.
   - In Vercel, add `PAYMONGO_SECRET_KEY`. Leave out `PAYMONGO_API_URL`: that one is only for the pretend page.
   - In PayMongo, make a webhook to `https://<the real address>/api/paymongo` for the event `checkout_session.payment.paid`. Put its secret in `PAYMONGO_WEBHOOK_SECRET`.
   - First use the test keys (`sk_test_...`) and pay once with a test card. Then switch both to the live ones.
   - `PAYMENT TO CHECK BY HAND` in the Vercel log means money came in that doesn't match a bill.
7. RentaKo admin: sign up on the real site, then run this once in Supabase under SQL Editor, with your own email:
   `insert into public.super_admins (user_id) select id from auth.users where email = 'you@example.com';`
8. Do the full sign up, log out and password reset test on a phone.
