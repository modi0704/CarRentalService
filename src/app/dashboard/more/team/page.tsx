import type { Metadata } from "next";
import { Suspense } from "react";
import { AskFirst } from "@/components/ask-first";
import { CopyButton } from "@/components/copy-button";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { getLimits } from "@/lib/billing/billing";
import { siteUrl } from "@/lib/env";
import { cancelInvite, removeAdmin } from "@/lib/shop/actions";
import { getShop } from "@/lib/shop/shop";
import { getInvites, getTeam } from "@/lib/shop/team";
import { teamCount } from "@/lib/shop/team-count";
import { PageFrame } from "../../page-frame";
import { InviteForm } from "./invite";

export const metadata: Metadata = { title: "Team" };

async function Team() {
  const shop = await getShop();
  const [team, { people: max }, invites] = await Promise.all([
    getTeam(),
    getLimits(),
    shop.isOwner ? getInvites() : [],
  ]);
  const full = max !== null && team.length + invites.length >= max;

  // Sent by the owner, for example in Messenger. RentaKo sends no invite emails.
  const message = (email: string) =>
    `You're invited to help run ${shop.name} on RentaKo.\n\n1. Open ${siteUrl()}/join\n2. Use this email: ${email}`;

  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-card border border-line bg-white">
        <h2 className="px-4 pt-4 text-section sm:px-5">
          {teamCount(team.length, max, shop.isOwner ? invites.length : undefined)}
        </h2>
        <ul className="divide-y divide-line">
          {team.map((person) => (
            <li key={person.user_id} className="flex min-h-18 items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">{person.name || person.email}</p>
                <p className="text-row break-words text-grey">{person.email}</p>
              </div>
              {person.role === "owner" ? (
                <span className="rounded-full bg-blue-100 px-3 py-1 text-small font-semibold text-blue-700">Owner</span>
              ) : (
                shop.isOwner && (
                  <AskFirst
                    button="Remove"
                    title={`Remove ${person.name || person.email}?`}
                    text="They can't open your shop anymore. Bookings they worked on stay."
                    yes="Remove"
                    no="Keep"
                    action={removeAdmin}
                  >
                    <input type="hidden" name="id" value={person.user_id} />
                  </AskFirst>
                )
              )}
            </li>
          ))}
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-x-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-semibold break-words">{invite.email}</p>
                <p className="text-row text-grey">Invited, hasn&apos;t joined yet</p>
              </div>
              <div className="-ml-3 flex">
                <CopyButton text={message(invite.email)}>Copy invite</CopyButton>
                <form action={cancelInvite}>
                  <input type="hidden" name="id" value={invite.id} />
                  <button className="min-h-11 rounded-field px-3 text-row font-bold text-red hover:bg-red-100">
                    Cancel
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </section>
      {shop.isOwner && !shop.canChange ? (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="info">Your shop is locked. You can remove people, but not invite them.</Notice>
        </div>
      ) : shop.isOwner ? (
        <InviteForm full={full} max={max} waiting={invites.map((invite) => invite.email)} />
      ) : (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="info">Only the shop owner can add or remove people.</Notice>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <PageFrame title="Team" back={{ href: "/dashboard/more", label: "More" }}>
      <Suspense fallback={<Loading rows={2} />}>
        <Team />
      </Suspense>
    </PageFrame>
  );
}
