import type { Metadata } from "next";
import { closedShopDays, idDaysAfterTrip, idDaysWithoutTrip, unusedLoginDays } from "@/lib/keep";
import { Contact, link, List, Part, Top } from "../parts";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What RentaKo keeps about you, why, and for how long.",
};

export default function Page() {
  return (
    <>
      <Top title="Privacy Policy" changed="Dec 25, 2026">
        RentaKo is online booking for car rental shops in the Philippines. This page tells you what we keep about you, why,
        and for how long. We follow the Data Privacy Act of 2012 (Republic Act 10173).
      </Top>

      <Part id="renters" title="If you rent a car">
        <p>
          You book with a car rental shop. The shop decides what it needs from you. RentaKo keeps it safe for the shop.
        </p>
        <List
          of={[
            <>
              <strong>What:</strong> your name, mobile number, your Facebook or email if you give it, your trip, a photo of
              your driver&apos;s license or ID, the picture of your receipt, and what you paid.
            </>,
            <>
              <strong>Why:</strong> so the shop can keep the car for you, know who drives it, check your payment and reach
              you. We don&apos;t use it for anything else.
            </>,
            <>
              <strong>Who sees it:</strong> the shop&apos;s owner and team. Other shops and other renters can&apos;t. Your ID
              and receipt are never on a public page.
            </>,
            <>
              <strong>How long:</strong> your ID photo is deleted {idDaysAfterTrip} days after your trip, or{" "}
              {idDaysWithoutTrip} days after a booking that was cancelled or not paid. The shop keeps the rest for its
              records. It is deleted {closedShopDays} days after the shop closes its RentaKo account, or sooner if you ask and
              the shop doesn&apos;t need it by law.
            </>,
            <>
              <strong>On your phone:</strong> one small file (a cookie) that opens your booking again. No ads and no tracking.
            </>,
          ]}
        />
      </Part>

      <Part id="shops" title="If you have a shop, or work in one">
        <List
          of={[
            <>
              <strong>What:</strong> your name and email, your password in a form nobody can read, your shop&apos;s details and
              cars, the payment details you show to renters, and what you paid for your plan.
            </>,
            <>
              <strong>Why:</strong> so you can log in and run your shop, and so we can help you and send you what you paid for.
            </>,
            <>
              <strong>Your plan:</strong> you pay on a page of PayMongo. We never see your card or your e-wallet password.
            </>,
            <>
              <strong>How long:</strong> as long as your shop is on RentaKo. Close it, and everything in it is deleted
              after {closedShopDays} days. A login without a shop is deleted when nobody used it for {unusedLoginDays} days.
              We only keep a list of what you paid us, because tax law asks for it.
            </>,
          ]}
        />
      </Part>

      <Part title="Fake bookings and break-ins">
        <p>
          To stop fake bookings we count how many come from one internet connection. We keep that connection in a scrambled
          form that can&apos;t be turned back, for up to 8 days. The companies that run our website also keep short technical
          logs.
        </p>
      </Part>

      <Part title="Who helps us">
        <p>We never sell your data. These companies store or send it for us, and may only use it for that:</p>
        <List
          of={[
            "Supabase: our database, files and log-in",
            "Vercel: our website",
            "PayMongo: payments of shops for their plan",
            "The company that sends our emails, such as to confirm your address",
          ]}
        />
        <p>Some of their computers are outside the Philippines, such as in Singapore.</p>
      </Part>

      <Part title="How we protect it">
        <p>
          Everything is sent encrypted. Each shop only gets its own data. IDs and receipts open with a link that works for one
          minute, and only for the shop&apos;s team. If something goes wrong and your data is at risk, we tell you and the
          National Privacy Commission within 72 hours.
        </p>
      </Part>

      <Part title="Your rights">
        <p>
          You can ask what we have about you, get a copy, correct it, or have it deleted. You can also say no to how it is
          used. For a booking, ask the shop first. You can always ask us too.
        </p>
        <p>
          Not happy with our answer? You can go to the National Privacy Commission at{" "}
          <a href="https://privacy.gov.ph" target="_blank" rel="noopener" className={link}>
            privacy.gov.ph
          </a>
          .
        </p>
      </Part>

      <Contact />
    </>
  );
}
