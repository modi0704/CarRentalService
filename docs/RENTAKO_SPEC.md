# RentaKo: Final Product Spec

**Status:** FINAL v1 · **Date:** 2026-12-24
**What it is:** A hosted, multi-tenant SaaS for car rental shops in the Philippines. Each shop gets its own booking page and admin dashboard. Shops pay a monthly or annual subscription, and the plan sets how many vehicles they can list.
**First market:** the owner's own city/region (e.g. Cotabato), then the rest of the Philippines.
**Replaces:** the Google Apps Script version (`carrentalservice-repo`).

---

## 1. Decisions (locked)

| Topic | Decision |
|---|---|
| Name | **RentaKo** ("my rental") |
| Domain | `rentako.com` is taken. Probably available (confirm at a registrar): `rentako.ph`, `rentako.com.ph`, `rentako.app`, `rentako.co` |
| Booking model | Each shop has its own page: `rentako.ph/<shop-slug>`. No marketplace in v1 |
| Platform | Mobile-friendly web app (browser). No app-store apps in v1 |
| Tech stack | Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, Storage) + Tailwind CSS, hosted on Vercel |
| Shop sign-up | Self sign-up → 14-day free trial → pick a plan |
| Renters | Book as guests (name + phone). No renter login. They track their booking on a status page (booking ID + phone) |
| Notifications | Messenger link to the shop + in-app status page / dashboard. **No SMS or email to renters in v1.** The only emails are shop-owner account emails (sign-up, password reset, billing) |
| Language / locale | English UI · currency PHP · timezone Asia/Manila |
| Builder | Claude writes the code phase by phase; the owner tests each phase |
| Budget | About ₱3,000/month at launch (Supabase Pro + Vercel Pro + domain) |

---

## 2. Plans & pricing

| Plan | Vehicles | Monthly | Annual (2 months free) | Admin users |
|---|---|---|---|---|
| **Starter** | 3 | ₱499 | ₱4,990 | 1 |
| **Growth** | 8 | ₱999 | ₱9,990 | 2 |
| **Business** | 15 | ₱1,799 | ₱17,990 | 5 |
| **Premium** | **Unlimited** | ₱3,499 | ₱34,990 | Unlimited |

**Extra vehicle:** ₱200 per vehicle per month (₱2,000 per year on annual plans). Available on Starter, Growth and Business. It is recurring and renews with the subscription.

### Features by plan

| Feature | Starter | Growth | Business | Premium |
|---|:-:|:-:|:-:|:-:|
| Booking page, catalog, price calculator | ✓ | ✓ | ✓ | ✓ |
| No double-booking + date blocks | ✓ | ✓ | ✓ | ✓ |
| Self-drive / with-driver rates, out-of-town surcharge | ✓ | ✓ | ✓ | ✓ |
| ID + receipt uploads | ✓ | ✓ | ✓ | ✓ |
| Reservation hold + fee, deposit & payment tracking | ✓ | ✓ | ✓ | ✓ |
| Manual GCash / Maya / bank payments | ✓ | ✓ | ✓ | ✓ |
| Basic reports (bookings, revenue) | ✓ | ✓ | ✓ | ✓ |
| Advanced reports (revenue per car, utilization, deposits) | — | — | ✓ | ✓ |
| Custom branding (logo, colors, no "Powered by RentaKo") | — | — | — | ✓ |
| Multi-branch | — | — | — | ✓ |
| Priority support | — | — | — | ✓ |
| Automatic payments (shop's own PayMongo/Xendit) | — | — | — | ✓ *(v1.1)* |
| Custom domain | — | — | — | ✓ *(v1.1)* |

### Upgrade vs. extra vehicle

The extra-vehicle price (₱200) is higher than every plan's built-in cost per car (₱166 / ₱125 / ₱120), so upgrading always wins for bigger jumps. The app shows the cheaper option when a shop hits its limit.

| Plan | Extra vehicles still cheaper | Upgrade at |
|---|---|---|
| Starter (3) | Up to 2 → ₱899 for 5 cars | 6+ cars → Growth |
| Growth (8) | Up to 3 → ₱1,599 for 11 cars | 12+ cars → Business |
| Business (15) | Up to 8 → ₱3,399 for 23 cars | 24+ cars → Premium |

### Launch offers
- 14-day free trial with Business limits, no card required.
- Annual plan = 10× the monthly price.
- Founding customers (first 10–20 shops): lower price locked for life.

---

## 3. Renter booking flow

```
Browse cars → pick dates + options → see price → fill form + upload ID
   → HELD (car blocked, countdown shown)
       ├─ renter pays reservation fee + uploads receipt → PAYMENT SUBMITTED
       │      ├─ owner verifies → CONFIRMED
       │      └─ owner rejects  → CANCELLED (car released)
       ├─ (automatic gateway, v1.1) payment succeeds → CONFIRMED
       └─ time runs out, no payment → EXPIRED (car released)
CONFIRMED → owner marks pickup (balance paid: cash or GCash) → ACTIVE
ACTIVE → owner marks return (deposit refunded or kept) → COMPLETED
Cancel (renter or owner) → CANCELLED, with the shop's refund rule applied
```

### Rules
1. **Hold length:** set by the shop (default 12 hours). The hold ends at **whichever comes first**: hold length after booking, or 1 hour before pickup.
2. **Too close to pickup:** if pickup is less than 2 hours away, the booking form asks the renter to message the shop instead (Messenger link).
3. **Reservation fee:** set by the shop, as a fixed amount (e.g. ₱500) or a percent of the rent (e.g. 20%). It counts toward the grand total.
4. **Receipt uploaded in time:** the hold timer stops while the owner reviews it.
5. **Anti-spam:** one unpaid hold per phone number per shop at a time. One internet connection: 3 unpaid at a time and 8 a day per shop. One phone number: 5 a day in all shops.
6. **Balance:** paid at pickup in cash or by GCash/Maya/bank. The owner records the method and amount.
7. **Security deposit (optional, each shop decides):** in Booking rules the shop chooses "No deposit" or "Ask for a deposit" with its usual amount. A car can have its own amount, or none. Collected at pickup and recorded. Refunded (or partly kept, with a note) at return. The renter sees what was returned and why a part was kept. *(Option added by the owner, Dec 25, 2026)*
8. **Cancellation rule (each shop picks one):** reservation fee non-refundable, **or** refundable if cancelled at least X hours before pickup. Refunds are done by the shop outside the app; the app records them.
9. **Status page:** the renter opens it with booking ID + phone. It shows status, countdown, payment instructions (QR / account numbers), the upload button, and the Messenger link.

### Pricing calculation (same as the current app)
- Days = return − pickup, rounded **up** to whole 24-hour days (minimum 1).
- Base rent = days × (self-drive rate or with-driver rate).
- Out-of-town surcharge = days × the vehicle's surcharge (only if trip scope = Out of Town).
- Grand total = base rent + surcharge. The security deposit is shown separately and is refundable.

### Double-booking prevention
- A vehicle can't have two overlapping time ranges among bookings in `held`, `payment_submitted`, `confirmed` or `active`, plus date blocks.
- This is enforced **in the database** (Postgres exclusion constraint on a time range + a check inside the booking-create function), not only in the UI.
- Expired holds are cleared by a scheduled job every 5 minutes. The booking-create function also clears stale holds for that vehicle first, so availability is always correct.

---

## 4. Shop (owner) features

- **Settings:** business name, logo, slug, base city, Messenger link, GCash/Maya QR + account name/number, bank details, reservation fee, hold length, cancellation rule, security deposit (off, or a usual amount).
- **Fleet:** add, edit or archive vehicles, with photos, category, transmission, seats, fuel, rates, surcharge, deposit, and status (Available / Maintenance / Hidden). The plan's vehicle limit is enforced here.
- **Bookings:** list + calendar view, filters by status, verify/reject receipts, mark pickup/return, record payments, deposit refunds, notes.
- **Date blocks:** walk-in, maintenance, owner use.
- **Reports:** basic on all plans, advanced on Business and Premium.
- **Team:** invite admin users, up to the plan's limit.
- **Billing:** current plan, usage (cars used / limit), upgrade/downgrade, buy/remove extra vehicles, invoices.

## 5. Super-admin (RentaKo owner)

- All shops: plan, status, vehicle count, trial end, last activity.
- Revenue: monthly recurring revenue (MRR), active / trial / past-due / locked counts.
- Actions: extend a trial, apply founding-customer pricing, lock/unlock a shop, mark an invoice as paid (for manual GCash payments).

---

## 6. Vehicle-limit enforcement

1. Limit = plan's vehicles + extra vehicles. Premium has no limit.
2. Every vehicle that isn't archived counts, **including Maintenance and Hidden**.
3. Archived vehicles don't count, can't be booked or blocked, and don't show publicly. Un-archiving goes through the same limit check as adding a new vehicle.
4. The check runs on the server/database, inside a transaction.
5. At the limit, the "Add vehicle" button opens a screen with both options (buy an extra vehicle or upgrade) and their prices.
6. **Buying an extra vehicle:** charged now (prorated), then renews at the full price.
7. **Removing an extra vehicle:** takes effect at renewal. Not allowed while the slot is in use.
8. **Upgrading:** immediate, with the price difference prorated. Extra vehicles the new limit already covers are removed.
9. **Downgrading:** takes effect at renewal. Blocked if the fleet would go over the new limit. Data is never auto-deleted.

## 7. Subscription lifecycle

| Status | Admin | Public booking page |
|---|---|---|
| `trial` (14 days) | Full, Business limits | On |
| `active` | Full, plan limits | On |
| `past_due` (7-day grace) | Full + "update payment" banner | On |
| `locked` | View + export only | New bookings off; existing confirmed bookings stay |
| `cancelled` | Export only; data deleted after 90 days (with notice) | Off |

**How RentaKo collects subscription payments:** PayMongo (card, GCash, Maya). E-wallet payers get an invoice before each renewal. Webhooks update the subscription status; a browser confirmation is never trusted. The super-admin can also mark manual payments as paid.

---

## 8. Data model (Supabase / Postgres)

```
businesses      id, name, slug (unique), logo_url, base_city, messenger_url,
                gcash_qr_url, gcash_name, gcash_number, maya_name, maya_number,
                bank_name, bank_account_name, bank_account_number,
                reservation_fee_type (fixed|percent), reservation_fee_value,
                hold_hours (default 12),
                cancel_rule (non_refundable|refundable_before), cancel_hours,
                usual_deposit (NULL = the shop asks for no deposit), created_at
branches        id, business_id, name, address, created_at -- Premium
memberships     user_id, business_id, role (owner|admin)
plans           id, name, vehicle_limit (NULL = unlimited), price_monthly, price_annual,
                extra_vehicle_price_monthly, extra_vehicle_price_annual,
                max_admin_users, features (jsonb)
subscriptions   id, business_id, plan_id, status, billing_cycle, extra_vehicles,
                trial_ends_at, current_period_start, current_period_end, grace_ends_at,
                pending_plan_id, pending_billing_cycle, pending_extra_vehicles, next_period_paid,
                is_founding, locked_plan_id, locked_price_monthly,
                lock_reason (set when RentaKo locked the shop itself),
                closed_at (status cancelled: data is deleted 90 days later)
invoices        id, business_id, subscription_id, amount, description, status,
                kind, plan_id, billing_cycle, extra_vehicles, checkout_id,
                payment_method, external_ref, issued_at, paid_at
vehicles        id, business_id, branch_id, name_model, plate_number, category,
                transmission, seats, fuel_type, self_drive_rate, with_driver_rate,
                out_of_town_surcharge, security_deposit (NULL = usual amount, 0 = none),
                status, photo_paths, features_notes, archived_at, created_at
bookings        id, code (e.g. RK-2027-4821), business_id, vehicle_id,
                customer_name, customer_phone, customer_social_or_email,
                drive_option, trip_scope, destination,
                pickup_at, return_at, total_days, base_rent_total, surcharge_total,
                grand_total, security_deposit, reservation_fee,
                status (held|payment_submitted|confirmed|active|completed|cancelled|expired),
                hold_expires_at, id_photo_path, receipt_photo_path, payment_ref,
                admin_notes, cancelled_reason, created_at,
                renter_key (opens the renter's own status page), refund_until,
                paid_with, receipt_sent_at, receipt_checked_at,
                cancelled_at, cancelled_by (renter|shop), refund_due,
                deposit_kept, deposit_kept_reason, deposit_returned_at,
                picked_up_at, returned_at, id_photo_deleted_at
payments        id, booking_id, type (reservation_fee|balance|deposit|deposit_refund|refund),
                method (gcash|maya|bank|cash|gateway), amount, reference, recorded_by, created_at
date_blocks     id, business_id, vehicle_id, start_at, end_at, reason, notes, created_at
super_admins    user_id, created_at                      -- the RentaKo owner
admin_log       id, business_id, admin_id, what, at      -- what the RentaKo owner changed

-- Not readable from outside:
reservation_tries  booking_id, business_id, connection (scrambled), phone, at -- limits, kept 8 days
old_payments       shop_name, description, amount, paid_at, ...  -- of deleted shops, for tax
contact            messenger_url, email, company, address        -- how to reach RentaKo, one row
```

- **Tenant isolation:** Supabase Row Level Security on every table. A user only sees rows for businesses they belong to.
- **Files:** private storage buckets (vehicle photos are public; IDs and receipts are private). IDs and receipts are shown only through short-lived signed URLs.
- **Public booking page:** reads go through restricted server functions that expose only public vehicle fields and availability, never other renters' data.

---

## 9. Security & compliance

- Data Privacy Act (RA 10173): RentaKo stores government IDs. The owner should register with the National Privacy Commission (NPC) and publish a Privacy Policy + Terms.
- Encrypted storage, signed URLs, no public links to IDs or receipts.
- Owner accounts: email + password, with password reset. Strong-password rule.
- Shops can export their data at any time.

## 10. Open items (don't block building)

- [ ] Buy the domain (owner)
- [ ] Storage limit per plan and the Premium fair-use limit
- [ ] VAT on subscription invoices (registered or non-VAT)
- [ ] NPC registration, Privacy Policy, Terms (owner; templates can be drafted later)
