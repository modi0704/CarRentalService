# RentaKo

Online booking for car rental shops in the Philippines.
The spec, build plan and design are in the folder above this one.

## Run it on this PC

Double-click `Start RentaKo.cmd`. It needs Node.js and Docker Desktop.

| What | Where |
|---|---|
| RentaKo | http://localhost:3000 |
| Test emails (nothing is really sent) | http://127.0.0.1:54324 |

On a new PC, first run `npm install`, copy `.env.example` to `.env.local`, and fill in the key shown by `npx supabase status`.

## Check the code

| Command | What it does |
|---|---|
| `npm test` | Database tests: double booking, each shop sees only its own data, private files. The database must be running |
| `npm run lint` and `npm run types` | Code checks |
| `npm run build` | Full build, same as online |
| `npm run db:update` | Adds new database changes and keeps the data. `Start RentaKo.cmd` does this by itself |
| `npm run db:reset` | Empties the local database and rebuilds it. Deletes local accounts |
| `npm run db:types` | Run after changing a table |

## Going online

1. Accounts needed: GitHub, Supabase, Vercel.
2. Database: `npx supabase link`, then `npx supabase db push`.
3. Login settings: copy the `auth` part of `supabase/config.jsonc` to the online project (password rule, email confirmation, both email templates). Set the site address to the real one.
4. Email: Supabase's own sender only allows a few emails per hour. Connect a real email sender before launch.
5. Vercel: add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SITE_URL` (the real address) under Environment Variables. Never put keys in the code.
6. Do the full sign up, log out and password reset test on a phone.
