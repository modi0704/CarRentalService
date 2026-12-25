import type { Metadata } from "next";
import Link from "next/link";
import { closedShopDays } from "@/lib/keep";
import { Contact, link, List, Part, Top } from "../parts";

export const metadata: Metadata = { title: "Terms", description: "The rules for using RentaKo." };

export default function Page() {
  return (
    <>
      <Top title="Terms" changed="Dec 25, 2026">
        These are the rules for using RentaKo. By making an account or booking a car here, you agree to them.
      </Top>

      <Part title="What RentaKo is">
        <p>
          RentaKo gives car rental shops a booking page and tools to run their shop. We don&apos;t own or rent out cars. When
          you book a car, your agreement is with the shop, not with RentaKo.
        </p>
      </Part>

      <Part id="renters" title="If you rent a car">
        <List
          of={[
            "The shop sets its prices and rules, such as the reservation fee and what you get back if you cancel. You see them before you book.",
            "You pay the shop, not RentaKo. Refunds and deposits also come from the shop.",
            "Give your own, real details and ID. The shop can refuse a booking that isn't real.",
            "Don't book cars you don't plan to rent. We limit how many unpaid bookings you can have.",
          ]}
        />
      </Part>

      <Part id="shops" title="If you have a shop">
        <List
          of={[
            "You may run a car rental business, and you may rent out the cars you add.",
            "Your prices and car details are true, and you honor the bookings you confirm.",
            "Use renters' details and IDs only for their booking. Don't share or sell them.",
            "Keep your password to yourself. You answer for what your team does in your shop.",
          ]}
        />
      </Part>

      <Part title="Plans and payments">
        <List
          of={[
            "The first 14 days are free. After that you choose a plan and pay for a month or a year ahead.",
            "We never take money by ourselves. We remind you in the app when it's time to pay.",
            "If you don't pay, you have 7 more days. Then your shop is locked: renters can't book, and you can only look and download your data. Confirmed bookings stay. Paying opens your shop again.",
            "We don't return money for days you didn't use.",
            "If our prices go up, we tell you at least 30 days before you pay the new price.",
          ]}
        />
      </Part>

      <Part title="What isn't allowed">
        <p>
          Fake shops or bookings, anything against the law, and trying to get into other people&apos;s data. We can lock a shop
          that does this. You will see the reason in the app.
        </p>
      </Part>

      <Part title="Closing your shop">
        <p>
          You can close your shop at any time under More, Your data. You have {closedShopDays} days to download your data or
          open the shop again. After that it is deleted.
        </p>
      </Part>

      <Part title="When something goes wrong">
        <p>
          We do our best to keep RentaKo working and your data safe, but we can&apos;t promise that it always works. We
          aren&apos;t responsible for the cars, for accidents, or for what a shop and a renter agree or do. If we do owe you
          something, it is never more than what you paid us in the last 3 months. This doesn&apos;t take away rights that the
          law gives you.
        </p>
      </Part>

      <Part title="Changes and law">
        <p>
          If we change these rules, the new date is on top of this page. We tell shops about big changes at least 30 days
          before. Philippine law applies. How we handle your data is in our{" "}
          <Link href="/privacy" className={link}>
            Privacy Policy
          </Link>
          .
        </p>
      </Part>

      <Contact />
    </>
  );
}
