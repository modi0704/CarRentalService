# RentaKo: Design

**Status:** APPROVED by the owner on 2026-12-25
**Spec:** [RENTAKO_SPEC.md](RENTAKO_SPEC.md) · **Preview:** [RENTAKO_DESIGN_PREVIEW.html](RENTAKO_DESIGN_PREVIEW.html)

## 1. Choices made with the owner

| Topic | Choice |
|---|---|
| Feel | Friendly and clean |
| Colors | Dark blue + yellow |
| Light / dark | Light only |
| Logo | Coming later. Use the word "RentaKo" in plain text for now, no symbol |
| Font | Rounded and friendly: Plus Jakarta Sans |
| Booking page vs dashboard | Same family, different layout. Booking page is roomy with big photos. Dashboard is compact |
| Style reference | GCash, for ideas only: blue top area, icon menu, one clear main button. Never copy its logo, icons or exact blue |

## 2. Colors

### RentaKo colors

| Name | Code | Used for |
|---|---|---|
| Dark blue (`blue-900`) | `#12235A` | Top area, titles on yellow, selected items |
| Blue (`blue-700`) | `#1D3A8F` | Links, icons, focus ring |
| Soft blue (`blue-100`) | `#E6EBF8` | Icon backgrounds, selected rows |
| Yellow (`yellow-500`) | `#FFCB2E` | The one main button on a screen |
| Yellow pressed (`yellow-600`) | `#F5B800` | Main button when pressed or hovered |
| Soft yellow (`yellow-100`) | `#FFF1C2` | Notices that need attention |

### Neutral colors

| Name | Code | Used for |
|---|---|---|
| Ink | `#161B2E` | Main text |
| Grey text | `#5A6072` | Labels, less important text |
| Field border | `#868C9C` | Borders of inputs |
| Line | `#E2E3E8` | Card borders, dividers |
| Page | `#F5F5F3` | Page background |
| White | `#FFFFFF` | Cards, inputs |
| Red | `#B3261E` | Errors, delete buttons |

Rules:
- Yellow is for **one** main button per screen. Text on yellow is always dark blue, never white.
- Yellow is never used for text on white.
- Color never carries meaning alone. Status always has an icon and a word too.
- Text contrast is at least 4.5:1. All pairs above were checked.

### Shop colors (Premium)

A Premium shop sets its own logo and colors on its booking page and status page. The dashboard always keeps RentaKo colors.

- The shop picks a **main color** (top area, links, selected items) and can also pick a **button color**. If it picks no button color, buttons use the main color.
- The app works out the rest:
  - `brand-text`: white or ink, whichever is easier to read on the main color
  - `button-text`: same rule, on the button color
  - `brand-strong`: the main color, darkened until it reaches 4.5:1 on white and on `brand-soft`. Used for links and icons
  - `brand-soft`: 10% main color + 90% white
  - `step` and `step-left`: the small bars of "Step 1 of 3". The same as `brand-text`, so they never disappear when the buttons have the main color
- These are CSS variables set on the booking page, so no component has a fixed RentaKo color inside it.
- Status badge colors, errors and grey text **never** change.
- Starter, Growth and Business shops use RentaKo colors, show their shop logo or name, and "Powered by RentaKo" at the bottom.

> Build note: the `businesses` table needs two more optional columns, `brand_color` and `brand_button_color`. Add them in Phase 1.

## 3. Font

**Plus Jakarta Sans**, loaded with `next/font`. Fallback: system font.

| Use | Size / line height | Weight |
|---|---|---|
| Page title | 28 / 34 | 800 |
| Section title | 20 / 26 | 700 |
| Card title, price | 17 / 24 | 700 |
| Body, inputs | 16 / 24 | 400–500 |
| Dashboard rows, labels | 14 / 20 | 500–600 |
| Smallest text | 13 / 18 | 500 |

Nothing smaller than 13. Inputs are always 16 so iPhones don't zoom in. Sentence case everywhere, no all-caps labels.

## 4. Spacing and shape

- Spacing steps: 4, 8, 12, 16, 24, 32, 48.
- Side margin: 16 on phones, 24 on tablets, 32 on PCs.
- Corners: inputs and buttons 12, cards 16, bottom sheets 20 (top corners), badges fully round.
- Cards have a 1px line and no shadow. Shadows are only for things that float: bottom bar, sheets, menus.
- Widest content: booking page 1080, dashboard 1240.
- Tap targets are at least 44 × 44.

## 5. Components

### Buttons
| Type | Look | Use |
|---|---|---|
| Main | Yellow, dark blue text, height 48 | The next step. One per screen |
| Second | White, 1px border, ink text | Other choices |
| Text | Blue text only | Small actions such as "Change" |
| Danger | White, red text and border. Solid red only in the final "Are you sure?" box | Cancel, delete, reject |

Dashboard buttons are 44 high. A loading button keeps its width, shows a spinner and can't be tapped twice.

### Forms
- Label above the field, always visible. Hints go under the field.
- Error: red border, icon and a short sentence that says how to fix it, such as "Enter an 11-digit mobile number."
- Phone uses the number keypad. Money fields show ₱ in front.
- Photo upload: a large box with an icon. After choosing: small picture, "Uploaded" and "Change".
- Long forms are split into steps with a progress bar on top.

### Cards
- **Car card (booking page):** big photo (16:10), name, 3 facts with icons, price per day, total for the chosen dates.
- **Row card (dashboard):** small photo or starter picture, two lines of text, badge or button on the right.
- A car that isn't free stays in the list: greyed photo, "Booked" label and the date it's free again.
- If a shop has two of the same car, show the end of the plate ("Plate ends in 863") so people can tell them apart.

### Status badges

| Status in the system | Word shown | Icon | Background | Text |
|---|---|---|---|---|
| `held` | Waiting for payment | `clock` | `#FFF1C2` | `#7A4B00` |
| `payment_submitted` | Checking payment | `receipt` | `#E0E9FF` | `#1D3A8F` |
| `confirmed` | Confirmed | `check` | `#DDF3E4` | `#14603A` |
| `active` | On trip | `car` | `#12235A` | `#FFFFFF` |
| `completed` | Completed | `flag` | `#E9EAEE` | `#3F4556` |
| `cancelled` | Cancelled | `cancel` | `#FCE3E0` | `#A12A1E` |
| `expired` | Expired | `expired` | `#FFFFFF`, 1px `#868C9C` border | `#5A6072` |

Car status: Available (green), Maintenance (yellow), Hidden (grey), Archived (white with border).
Shop plan status: Trial (light blue), Active (green), Payment due (yellow), Locked (red), Cancelled (grey).

### Icons
Our own set of flat, filled 2D vector icons (SVG) in `design-assets/icons/`. No emoji and no other icon sets.
- **Color icons** (dark blue, light blue, yellow): menus, tab bar, upload boxes, empty screens. 26px in the tab bar, 30px or more elsewhere. In the tab bar, the page you're on is in color and the rest are grey.
- **Small icons** (`icons/small/`, one color): badges, buttons and car facts, 16 to 20px. They take the color of the text beside them. Added in Phase 3: `archive`, `hidden`, `menu`, `plus`, `search`, `wrench`. Added in Phase 9: `pin`, and the color icon `colors`. Added in Phase 10: the color icon `download`.
- An icon always has a word beside it, except back, close and menu.

### Starter car pictures
- 30 flat vector car pictures (SVG, about 30 KB each) in `design-assets/cars/`. Names and types are in `design-assets/cars.json`. Drawn by GPT, then turned into real vector files.
- **Adding a car:** the shop picks the model and gets its picture right away. "Use my own photo" replaces it any time, and "Use sample again" brings it back.
- Renters see a small "Sample picture" label until the shop adds a real photo, so nobody thinks it shows the actual car or color.
- A model that isn't in the 30 gets the icon of its car type (sedan, hatchback, SUV, 7-seater, pickup, van).
- No brand logos and no plate numbers in the pictures.
- Build note: `vehicles` needs a `sample_picture` column (the picture's id). Show it only when `photo_paths` is empty. Add it in Phase 1; the picker is part of Phase 3.
- The list: Toyota Vios, Wigo, Raize, Corolla Cross, Avanza, Veloz, Rush, Innova, Innova Zenix, Fortuner, Hilux, HiAce Commuter, HiAce Grandia · Mitsubishi Mirage G4, Xpander, Montero Sport, Strada, L300 · Honda City, Brio, BR-V · Nissan Almera, Navara, Urvan · Hyundai Accent, Stargazer, Staria · Ford Everest, Ranger · Suzuki Jimny.
- How the list was made: there is no official "most rented" ranking in the Philippines. It combines cars found on rental company pages with 2025 sales numbers. The Urvan is our own pick.

### Messages
- Small notice at the bottom for "Saved". It disappears after 4 seconds.
- Errors stay on the screen until fixed.
- Loading: grey shapes in the place of the content.
- Empty screen: one sentence and one button, such as "No cars yet" + "Add your first car".

## 6. Words, money and dates

- Plain English and short sentences. No technical words: "Waiting for payment", not "Held".
- Money: `₱3,600`. No centavos unless needed.
- Dates: `Dec 27, 2026`. With time: `Dec 27, 2026, 8:00 AM`. Always Manila time.
- Buttons say what they do: "Reserve this car", "Upload receipt", "Approve payment".

## 7. Phone layouts

### Renter side (roomy, one column, big photos)

**Shop booking page** (`/<shop-slug>`)
1. Top area in the shop's main color: logo, shop name, city, "Message" button (Messenger).
2. Trip box overlapping the top area: pickup, return, self-drive or with driver, in town or out of town.
3. Filter chips: All, Sedan, SUV, Van, and so on (only types the shop has).
4. Car cards. Free cars first, then booked ones.
5. Footer: "My booking" link, "Powered by RentaKo" (not on Premium).

**Car details**
1. Photo gallery, swipe sideways. Back button on top of the photo.
2. Name, facts, notes from the shop.
3. Dates (tap to change) and driver / trip choice.
4. Price list: rent, out-of-town charge, total. Then separately: reservation fee to pay now, balance at pickup, refundable security deposit.
5. Sticky bottom bar: total on the left, "Reserve this car" on the right.

**Booking form** (3 steps with a progress bar)
1. **Trip:** destination, check dates and choices.
2. **Your details:** name, mobile number, Facebook or email, photo of ID.
3. **Check and reserve:** full summary, cancellation rule, "Reserve this car".
- Pickup less than 2 hours away: the form is replaced by "Message the shop" with a Messenger button.
- Dates taken while filling the form: say so and offer other free cars.

**Renter status page** (booking number + phone)
1. Status in the top area, with a large countdown while waiting for payment.
2. What to do now: amount, account name and number with "Copy", QR code, "Upload receipt".
3. Progress line: Reserved → Payment checked → Pickup → Return.
4. Booking summary and price.
5. "Message the shop" and "Cancel booking" (shows the shop's refund rule first).

### Owner side (compact, more on one screen)

**Bottom menu on phones:** Home, Bookings, Calendar, Cars, More. **On PCs:** the same items in a left side menu.

**Dashboard home**
1. Blue top area: shop name, date, and three numbers for today (receipts to check, pickups, returns).
2. Icon menu, 4 per row: Bookings, Calendar, Cars, Block dates, Reports, Team, Plan, Settings.
3. "Receipts to check": one row each with a "Check" button.
4. "Today": pickups and returns in time order.
5. This month's earnings.
6. A banner on top only when needed: trial ending, payment due, or locked.

**Bookings and calendar**
- List: search, status chips with counts, one row per booking. Tap to open the full booking with the ID, receipt and buttons for the next step.
- Calendar: one row per car with bars across the days. Car names stay in place while the days scroll sideways.

**Fleet list**
1. Top: "6 of 8 cars used" with a bar, and "Add car".
2. Search and status chips.
3. Rows: photo, name, plate, daily rate, status badge, menu (Edit, Block dates, Archive).
4. At the limit, "Add car" opens a screen with two choices side by side and their prices: buy an extra vehicle or upgrade. The cheaper one is marked.

**Billing / plan page**
1. Current plan, price, next payment date, plan status badge.
2. Cars used, with extra vehicles listed.
3. Plan cards stacked on phones, 4 across on PCs. Switch for monthly or annual ("2 months free").
4. Extra vehicles: minus and plus buttons with the new monthly price.
5. Invoices: date, amount, paid or unpaid.

## 8. Tailwind setup

- Put all colors above in the Tailwind theme as CSS variables. Never type a color code inside a component.
- Booking-page components use only `brand`, `brand-text`, `brand-strong`, `brand-soft`, `button`, `button-text`, `step`. RentaKo colors are the default values.
- Phones first. Breakpoints: 640 (large phone), 768 (tablet), 1024 (PC; the side menu appears).
- Keyboard focus is always visible: 3px ring in `blue-700`, or `brand-strong` on booking pages.
- Turn animations off when the phone asks for less motion.
