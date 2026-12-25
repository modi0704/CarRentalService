# RentaKo: Build Plan

**Spec:** [RENTAKO_SPEC.md](RENTAKO_SPEC.md) · **Design:** [RENTAKO_DESIGN.md](RENTAKO_DESIGN.md) (approved) · **Date:** 2026-12-24
**How we work:** Claude builds one phase at a time. Claude runs the whole test checklist and reports the results (the owner asked for this on Dec 25, 2026). The next phase starts when the owner says go. Update the status marks below as phases finish: `[ ]` pending · `[/]` in progress · `[x]` done.
**Code location:** `D:\CAR RENTAL SERVICES APP\rentako\` (new folder, its own git repository)

---

## Status

- [/] Phase 0: Accounts & tools (owner). Node.js, Git and GitHub are ready. Supabase, Vercel, PayMongo and the domain are still to do
- [x] Phase 1: Foundation. Owner tested it on this PC, Dec 25, 2026. Going online comes later (owner's choice, Dec 25, 2026)
- [x] Phase 2: Shop sign-up & settings. Tested by the owner, then by Claude from start to finish (Phases 1 and 2, Dec 25, 2026): all passed on this PC. Still to try: a real GCash QR.
- [/] Phase 3: Fleet & vehicle limits. Started Dec 25, 2026. Built and tested by Claude, waiting for the owner's OK
- [/] Phase 4: Public booking page. Started Dec 25, 2026. Built and tested by Claude, waiting for the owner's OK
- [/] Phase 5: Reservations & payments. Started Dec 25, 2026, with the security deposit option the owner asked for. Built and tested by Claude, waiting for the owner's OK. Still to try: a real GCash QR and receipt from a real phone
- [/] Phase 6: Owner dashboard. Started Dec 25, 2026. Built and tested by Claude, then tested again by GPT and fixed, waiting for the owner's OK
- [/] Phase 7: Subscription billing. Started Dec 25, 2026. Built and tested by Claude with a pretend PayMongo, waiting for the owner's OK and PayMongo test keys
- [/] Phase 8: Super-admin. Started Dec 25, 2026. Built and tested by Claude, waiting for the owner's OK
- [/] Phase 9: Plan features (reports, branding, branches). Started Dec 25, 2026. Built and tested by Claude, waiting for the owner's OK
- [/] Phase 10: Testing, pilot & launch. Started Dec 25, 2026. The part on this PC is built and tested by Claude, waiting for the owner's OK. Next: accounts, going online and the first shops, see `RENTAKO_GO_LIVE.md`
- [ ] v1.1: Automatic payments + custom domain

**Where we stopped (Dec 25, 2026):** everything that can be built without online accounts is built and tested. The code is on GitHub, and the owner continues on a laptop too (`LAPTOP.md`). Next are the owner's steps in `RENTAKO_GO_LIVE.md`: register the business, buy the domain, make a Facebook page and an email address. When the accounts are ready, Claude puts RentaKo online. Phases 3 to 10 still need the owner's OK.

---

## Phase 0: Accounts & tools (owner does this)
Create these accounts yourself; Claude can't create accounts for you:
- GitHub (stores the code)
- Supabase (database, login, file storage). Start free, move to Pro before launch
- Vercel (hosting). Start free, move to Pro before launch
- Domain: buy `rentako.ph` (or your pick)
- PayMongo (needed only in Phase 7)

Install on your PC: Node.js (LTS), Git.

**Done when:** you have the accounts and can run `node -v` and `git --version`.

## Phase 1: Foundation
- Next.js + TypeScript + Tailwind project, deployed to Vercel
- Supabase connected; full database tables from the spec, with Row Level Security
- Owner login: sign up, log in, log out, password reset
- Base layout: mobile-first, RentaKo look

**You test (on this PC first):** double-click `Start RentaKo.cmd`, sign up, log out, log back in, reset your password. Emails show at http://127.0.0.1:54324.

**Later, once the accounts are ready:** put it online (steps in `README.md`) and repeat the test on your phone.

## Phase 2: Shop sign-up & settings
- After sign-up: create your shop (name, slug/link, city). The 14-day trial starts
- Settings page: logo, Messenger link, GCash/Maya QR + numbers, bank details, reservation fee, hold length, cancellation rule
- Team invites (limited by plan)

**You test:** create a shop, fill in the settings, upload a GCash QR, invite a second admin.

**How it was built (not in the spec):**
- Only the shop owner can change settings and the team. Admins can look
- One person belongs to one shop
- Invites are tied to an email. The owner copies the invite and sends it, because the spec allows no invite emails
- The plan's number of admin users includes the owner and waiting invites
- Two additions to the data model: `businesses.maya_qr_url` and an `invites` table

## Phase 3: Fleet & vehicle limits
- Add, edit and archive vehicles, with photos (resized in the browser before upload)
- Plan vehicle limit enforced in the database; at the limit, the screen to buy an extra vehicle or upgrade (the payment itself comes in Phase 7)

**You test:** add cars up to the trial limit (15), try a 16th (blocked), archive one, then add again.

**How it was built (not in the spec):**
- The owner and admins can both add, change and archive cars
- Cars are never deleted, only archived, so old bookings keep their car
- A car with a booking that isn't finished can't be archived
- Two cars in use can't have the same plate. The plate is optional
- Every car needs at least one daily price: self-drive, with driver, or both. Prices are in whole pesos
- Up to 6 photos per car. Each has a small copy for lists, so pages stay light on mobile data
- "Add another like this" copies a car for shops with several of the same model
- The limit screen shows both prices. Its buttons go to paying for the plan (Phase 7)
- "Block dates" joins the car menu in Phase 6

## Phase 4: Public booking page
- `rentako.ph/<slug>`: catalog, filters, car details
- Date/time picker with live availability; price calculator (days, driver option, out-of-town)
- Booking form + ID upload → booking becomes **HELD**, double-booking blocked in the database

**You test:** book a car from your phone, then try booking the same car for overlapping dates (should fail), including from two phones at once.

**How it was built (not in the spec):**
- The page opens on tomorrow 8 AM for 1 day. Times go in 30-minute steps
- Pickup must be at least 2 hours away and at most 1 year ahead. A booking can be up to 90 days
- Booked cars and cars in Maintenance show in grey. Hidden and archived cars don't show at all
- Two cars with the same name also show the last 3 characters of their plate
- "Where are you going?" is required. "Facebook or email" is optional
- The ID photo is a driver's license for self-drive, or any valid ID with a driver
- One mobile number can have only one unpaid booking per shop
- The hold ends after the shop's hold hours, or 1 hour before pickup if that comes first
- If the ID photo doesn't upload, the booking is undone, so no car is held without an ID
- If the price changes while someone fills in the form, they see the new total before they reserve
- A percent reservation fee is a percent of the total
- Booking numbers look like RK-2026-1234
- After reserving, the renter sees the booking number and "Message the shop to pay". Payment steps come in Phase 5
- A locked shop's page says online booking is off. Renters can still message the shop
- Home now has "Your booking page" with Copy link and Open

## Phase 5: Reservations & payments
- Hold countdown, hold ends early before pickup, one unpaid hold per phone
- Status page (booking ID + phone): payment instructions, receipt upload, Messenger link
- Owner verifies/rejects the receipt → CONFIRMED / CANCELLED
- Expiry job releases unpaid holds
- Cancellation with the shop's refund rule; payment records (fee, balance, deposit, refunds)

**You test:** reserve and let it expire (use a short hold to test), reserve and upload a receipt, verify it, cancel one.

**How it was built (not in the spec):**
- **Security deposit option (owner's request):** More > Booking rules > Security deposit. New shops start with no deposit. A car left empty uses the usual amount, 0 means none for that car. Changing it never changes bookings already made
- RentaKo doesn't move money. It only keeps the record, so the shop sends refunds itself and then taps "Refund sent"
- The renter's page opens by itself after reserving. On another phone: "My booking" at the bottom of the shop's page, with the booking number and mobile number
- 10 wrong tries for one mobile number close that form for an hour, so nobody can guess bookings
- Starting to send a receipt in time counts as in time, also when the upload is slow (3 extra minutes, once)
- "Mark as paid" confirms a booking without a receipt, such as for cash. It also works after the time ran out, if the car is still free
- Rejecting a receipt cancels the booking, and the renter sees the reason
- If the renter cancels in time, the reservation fee goes back. The refund time is fixed when they reserve, so changing the rules later doesn't change it. Anything paid on top of the fee always goes back
- If the renter cancels while the receipt is still being checked, the shop first says if the money arrived
- If the shop cancels, it gives a reason and chooses to give the fee back or keep it
- Wrong records can be undone (payment, deposit, refund). The reservation fee can't
- A locked shop can look but not change anything, and its renters are told to ask the shop how to pay
- ID photos and receipts open through a link that works for 1 minute, only for the shop's own team
- Bookings shows what needs action first, then the newest 100 bookings. Home shows waiting receipts and refunds. Filters, calendar, pickup and return come in Phase 6

## Phase 6: Owner dashboard
- Bookings list + calendar; pickup (balance: cash/GCash) → ACTIVE; return (deposit refund) → COMPLETED
- Date blocks (walk-in, maintenance, owner use)
- Home screen: today's pickups/returns, pending receipts, basic revenue

**You test:** run one booking from start to finish, add a maintenance block, and check that the car can't be booked on those dates.

**How it was built (not in the spec):**
- "Car picked up" asks how the renter paid the rest and the deposit. "Not paid yet" is fine: it stays open on the booking
- "Car returned" asks about the deposit: all of it, keep a part (with a reason), or later
- After the trip, an unpaid balance or a deposit not given back shows on Home and Bookings until it's settled. A deposit also shows when the booking was cancelled
- If the amounts change on another phone while the pickup or return screen is open, nothing is saved and the new amounts show first
- A wrong tap on pickup or return can be undone. Payments stay, and each has its own Undo
- An early pickup works only if the car is free until then. A car can be on one trip at a time
- Back early: renters can book the car right away. Late: the car stays unavailable for the next 24 hours, up to its next booking, until it's marked as returned
- Blocked dates: up to 90 days at a time, starting within a year. They can't overlap a booking. Tap one on the calendar to see or remove it
- The calendar has one row per car. Cancelled and expired bookings don't show there
- Bookings has search (name, mobile, car, plate, booking number) and status buttons with counts
- "Earned" on Home is the fees and payments received minus refunds, by the day they were recorded. Deposits aren't counted, also not a part the shop kept
- Each booking has notes that only the team sees
- Reports and Plan join the Home menu when those phases are built

## Phase 7: Subscription billing
- Plan picker at the end of the trial; monthly/annual
- PayMongo checkout (card, GCash, Maya) + webhooks → active / past_due / locked
- Upgrade, downgrade, buy/remove extra vehicles, prorating, invoices
- Grace period + lock rules, including what happens when the 14-day trial ends (until then a trial keeps working)

**You test (PayMongo test mode):** pay for Starter, add 2 extra vehicles, upgrade to Growth, fail a payment and watch it go to grace, then lock.

**How it was built (not in the spec):**
- Until there is a PayMongo account, a pretend payment page opens on this PC. It answers the way PayMongo's guide describes. **Still to do:** repeat the test with real PayMongo test keys
- PayMongo needs a registered business (such as a DTI sole proprietorship) for GCash, Maya and cards
- Nothing is charged by itself. The shop pays each month or year with a tap. From 7 days before the end, Home asks for the next payment. No billing emails yet
- The end of the trial also gives 7 days to pay. Then the shop is locked. Paying opens it again at once
- Paying during the trial keeps the free days that are left
- Paying in the 7 days after the end counts from the old end date, so those days aren't free
- A bigger plan or more extra cars: now, and only the difference for the days that are left, in whole pesos (at least ₱20, PayMongo's minimum)
- A smaller plan, fewer extra cars, or month to year: at the next payment. It can be taken back until then
- A plan can't be chosen when the shop has more cars or people than it allows. The screen says how many extra cars are needed
- A shop has one open payment at a time. Choosing something else closes the old payment page
- RentaKo asks PayMongo itself if a page was paid. It also works when the payer closes the page. Money that doesn't match a bill is written in the log to check by hand
- A founding price is only for its own plan. The screen says so before changing (more in Phase 8)
- Only the owner can pay. Admins see the plan and are told to ask the owner
- A locked shop's owner can still archive cars and remove people, so a smaller plan fits

## Phase 8: Super-admin
- All shops, statuses, vehicle counts, MRR
- Extend a trial, founding pricing, lock/unlock, mark a manual invoice as paid

**You test:** double-click `Make RentaKo admin.cmd` and type the email of your account. Then open More > RentaKo admin: see your test shops, extend a trial, mark an invoice as paid.

**How it was built (not in the spec):**
- The admin pages are at `/admin`. Everyone else sees "Page not found" there
- Nobody can become RentaKo admin inside the app. Only the separate file (or the database itself, once online) can do it. That account can also have its own shop
- The admin sees shops, plans and payments, never renters, bookings, IDs or receipts. Only the number of new bookings in the last 30 days
- Every change is kept in a history on the shop's page
- Monthly income counts only Active shops. A yearly plan counts as 1/12 each month
- "Last used" is the last day someone from the shop used RentaKo
- Extend trial: 7, 14 or 30 more days, only for shops that never paid. It also opens a shop again whose trial ended
- Founding price: a lower monthly price for one plan, for life. It stays when the shop changes plans and comes back. A year costs 10 of those months. It can already be set during the trial
- Mark as paid: for the bill a shop started but didn't finish. The PayMongo page is closed first, so the shop can't pay twice
- Record payment: for a shop that sent money without starting a bill. The app works out the amount. A reference number can't be used for two payments
- If RentaKo locks a shop, paying doesn't open it. The shop sees the reason. Confirmed bookings stay. After unlocking, it goes on as before, or gets 7 days to pay

## Phase 9: Plan features
- Advanced reports (Business, Premium)
- Custom branding, multi-branch, "Powered by" removed (Premium)
- Features switched on and off by plan

**You test:** switch a test shop between plans and check that features appear and disappear.

**How it was built (not in the spec):**
- Plans: a smaller plan hides features, but deletes nothing. Back on the bigger plan, the colors and branches are there again. Before changing to a smaller plan, the screen lists what the shop will no longer have. A free trial has the Business features
- The database checks the plan too, not only the screens
- Reports: "Earned" is reservation fees and payments minus refunds, on the day they were recorded. Deposits aren't counted
- Reports: "New bookings" are the ones made in that month or year, by how they stand now
- Reports for each car: money, trips, and days rented out of the days the car was in the shop. A shop with branches sees this for each branch too, by where its cars are now
- Reports for deposits: received, returned and kept, and how much the shop holds now
- A locked shop can still see its reports
- Colors: a main color and a button color, from a list or any other color. The app picks white or dark words so everything stays easy to read. Colors that are almost white are refused
- On Premium "Powered by RentaKo" is gone, even without own colors. The shop's logo is also the small icon in the browser tab
- Branches share the shop's Messenger, payment details and team. A car is returned where it was picked up
- Only the owner adds, changes and removes branches (up to 50). The team can move a car to another branch in the car's form. A car can also have no branch
- Removing a branch keeps its cars and bookings
- Renters see where each car is picked up, and can choose a branch when there is more than one
- A booking shows the branch its car is at now. If the car moves to another branch before the trip, the booking shows the new one
- "Your questions answered first" (priority support) is only a promise on the plan card. RentaKo has to do it by hand

## Phase 10: Testing, pilot & launch
- Security review (tenant isolation, file access, payment webhooks)
- Two-step login for the RentaKo admin account
- A contact for shops (such as RentaKo's Messenger link) where the app says "Message RentaKo"
- Limit how many reservations one phone or connection can make, so nobody can hold every car as a joke
- Decide how long renters' ID photos are kept, and put it in the Privacy Policy
- Privacy Policy + Terms pages; data export
- Move Supabase + Vercel to Pro, connect the domain
- Pilot with 2–3 local shops (founding pricing), fix feedback, then launch

**Done when:** real shops take real bookings without help.

**You test:** open More > Your data and download the Excel file. Read `/privacy` and `/terms`. Then follow `RENTAKO_GO_LIVE.md`.

**How it was built (not in the spec):**
- Reservations: one internet connection can have 3 unpaid ones at a time in each shop, and make 8 a day in each shop. One mobile number can make 5 a day in all shops together. After that the renter is asked to message the shop
- The internet address is kept scrambled, and deleted after 8 days
- Admin login: a password and a 6-number code from an app on the phone. The database asks for it too. Shops log in as before
- ID photos: deleted 90 days after the trip (confirmed by the owner, Dec 25, 2026), or 7 days after a booking that was cancelled or not paid. Never while the renter still has the car. The booking shows when it was deleted
- Your data: one Excel file for the owner, also while the shop is locked or closed. No photos in it
- Closing a shop: only the owner can, after typing the shop's name. Not with open bookings, or while renters still wait for money or an answer. For 90 days the owner can download the data or open the shop again
- After 90 days a closed shop is deleted with all its photos. RentaKo keeps only the list of what the shop paid, for tax
- Logins without a shop are deleted when nobody used them for 90 days
- Deleting happens once a day, at about 3 AM
- "Message RentaKo" shows where a shop may need help. Nothing shows until the RentaKo admin fills in the contact
- Privacy and Terms are linked on the start page, at sign-up, in More, on the booking page and at the last booking step

## v1.1 (after launch)
- Automatic renter payments through each shop's own PayMongo/Xendit (Premium)
- Custom domain per shop (Premium)
