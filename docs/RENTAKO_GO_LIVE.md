# RentaKo: going online

Checked on Dec 25, 2026. Prices can change.

**How it works:** you make the accounts and pay for them. Claude does the technical part with you, step by step. Never send a password or a secret key in chat.

## 1. What you do first

Do these early. They can take days.

- [ ] **Register the business.** DTI business name and BIR Certificate of Registration (Form 2303). PayMongo needs both for GCash, Maya and cards.
- [ ] **Buy the domain**, such as `rentako.ph`. Check that it's free first.
- [ ] **Make a Facebook page** for RentaKo, so shops can message you.
- [ ] **Make an email address** for RentaKo. Everyone can see it.
- [ ] **Have a lawyer read** the Privacy Policy and the Terms (`/privacy` and `/terms`). Claude wrote them in plain English, but is not a lawyer.
- [ ] **Data privacy (NPC).** RentaKo keeps driver's licenses. You must register with the National Privacy Commission once you have those of 1,000 people, or earlier if they see your work as risky. Before that, you file a sworn declaration. Ask the lawyer about this too.

## 2. Accounts to make

| Account | For | Cost |
|---|---|---|
| GitHub | Keeps the code | Free |
| Supabase, **Pro** plan | Database, logins and photos. Choose Singapore | About $25 a month |
| Vercel, **Pro** plan | The website | $20 a month |
| An email sender, such as Resend | Emails to confirm an account and reset a password. Supabase's own only sends 2 an hour | Free or low at the start |
| PayMongo | Shops pay you for their plan | A fee per payment |

Turn on two-step login in each of them. You can start on the free plans to try everything, but go to Pro before the first real shop.

## 3. What Claude does with you

Say **"Let's put RentaKo online"** when section 2 is ready. Claude then:

1. Connects the code on GitHub. It is there already, and public, as you chose on Dec 25, 2026.
2. Sets up the online database and the login settings.
3. Connects Vercel, the domain and the email sender.
4. Connects PayMongo, first with test keys, then with the real ones.
5. Tests everything online.

You type the passwords and keys yourself. The technical list is in `README.md`.

## 4. Before the first real shop

- [ ] Sign up on the real site. Claude makes that account the RentaKo admin.
- [ ] Open the admin page **right away** and connect your phone.
- [ ] Fill in **RentaKo admin > How people reach you**. The Privacy Policy and the "Message RentaKo" buttons need it.
- [ ] On a real phone: make a shop, add your real GCash QR, book a car, pay, and send the receipt.
- [ ] Pay for a plan once with real money. Check that it arrives in PayMongo.

## 5. First 2–3 shops

- Choose shops you can visit. Sit beside them while they add their cars.
- Give them the founding price in RentaKo admin.
- Ask after one week: what was unclear, and what did you still do on paper?
- Tell Claude what they said. Fix that first, then invite more shops.

## 6. When something happens

| What | What to do |
|---|---|
| You lost the phone with your codes | On this PC: double-click `Make RentaKo admin.cmd` and answer yes. Online: tell Claude, it's one line in Supabase |
| A shop forgot its password | "Forgot password" on the login page |
| A renter asks to delete their data | The ID photo goes by itself after 90 days. For the rest, ask the shop, then tell Claude which booking |
| Someone saw data they shouldn't | Tell the National Privacy Commission and those people within 72 hours. Tell Claude right away |
| A payment came in but the plan didn't change | Open the shop in RentaKo admin and record the payment there |

**Backups:** Supabase Pro saves the database every day and keeps 7 days. Photos are **not** in those backups.
