You are taking over the RentaKo project: designing it, then building it. Open this session in the folder `D:\CAR RENTAL SERVICES APP`.

## What RentaKo is
A hosted, multi-tenant SaaS for car rental shops in the Philippines. Each shop gets its own booking page (`rentako.ph/<shop-slug>`) and an admin dashboard. Shops pay a monthly or annual subscription based on how many vehicles they have. It replaces my old Google Apps Script app.

## Read these first
1. `RENTAKO_SPEC.md`: the final product spec. **It is the source of truth.** Every decision in it is locked; don't re-open them unless I ask.
2. `RENTAKO_BUILD_PLAN.md`: the 10 build phases, with test steps and status checkboxes. Update the checkboxes as phases finish.
3. `carrentalservice-repo/`: the old Apps Script app. Use it only as a reference for business logic (pricing, date overlap, booking statuses). Don't copy its structure.

## About me
- I'm not a developer. You write all the code; I test each phase on my phone and PC.
- Keep explanations **short, direct and simple**. No over-explaining. Put details in files, not chat.
- Before a big decision that isn't in the spec, ask me with short multiple-choice questions.
- Give me simple, numbered test steps at the end of each phase, then stop and wait for my feedback.

## Task 1 (do this first): plan the look and theme
Before any app code, plan RentaKo's visual design with me:
1. Ask me short questions: brand feel (e.g. friendly/local vs premium/modern), main colors, light/dark mode, fonts, logo (do I have one?), apps or sites I like the look of, and whether the renter booking page and the owner dashboard should look different.
2. Then write `RENTAKO_DESIGN.md`: colors (with exact codes), fonts, spacing, buttons, forms, cards, status badges (held, payment submitted, confirmed, active, completed, cancelled, expired), icons, and the mobile layout of the key screens (shop booking page, car details, booking form, renter status page, owner dashboard, fleet list, billing/plan page).
3. Show me a visual preview I can look at in a browser (a sample page with the colors, components and 2–3 key screens) and get my approval before moving on.
4. Remember: Premium shops can use their own logo and colors on their booking page, so the theme must support a shop's brand color.

## Task 2: build the app
After I approve the design, follow `RENTAKO_BUILD_PLAN.md` one phase at a time:
- Phase 0 is mine (accounts and tools). Check that it's done before Phase 1. You can't create accounts for me.
- Code goes in `D:\CAR RENTAL SERVICES APP\rentako\` as its own git repository. Commit after each phase.
- Stack (locked): Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, Storage) + Tailwind CSS, hosted on Vercel.
- Must-haves: mobile-first; PHP currency; Asia/Manila timezone; Row Level Security on every table; double-booking blocked in the database; ID and receipt files private behind signed URLs; vehicle limits checked on the server; no secrets in the code (use environment variables).
- Mark each phase `[/]` when you start it and `[x]` when I confirm my tests pass.

Start with Task 1: read the three sources above, then ask me your design questions.
