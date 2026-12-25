import type { Metadata } from "next";
import { Suspense } from "react";
import { SubmitButton } from "@/components/button";
import { MessageRentaKo } from "@/components/message-rentako";
import { PlanBadge } from "@/components/plan-badge";
import { RowLink } from "@/components/row-link";
import { logOut } from "@/lib/auth/actions";
import { getUser, isSuperAdmin } from "@/lib/auth/user";
import { getLimits } from "@/lib/billing/billing";
import { formatDate } from "@/lib/date";
import { formatPeso } from "@/lib/money";
import { getBranches } from "@/lib/shop/branches";
import { getShop, pictureUrl } from "@/lib/shop/shop";
import { getInvites, getTeam } from "@/lib/shop/team";
import { teamCount } from "@/lib/shop/team-count";
import { LegalLinks } from "@/components/legal-links";
import { PageFrame } from "../page-frame";

export const metadata: Metadata = { title: "More" };

async function ShopCard() {
  const { name, logo_url, subscription } = await getShop();
  const logo = pictureUrl(logo_url);
  return (
    <>
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
        <img src={logo} alt="" className="size-14 shrink-0 rounded-field object-contain" />
      )}
      <div className="min-w-0">
        <p className="mb-1.5 text-card break-words">{name}</p>
        <PlanBadge status={subscription.status} />
      </div>
    </>
  );
}

const City = async () => (await getShop()).base_city;

async function Payments() {
  const shop = await getShop();
  const ways = [shop.gcash_number && "GCash", shop.maya_number && "Maya", shop.bank_account_number && "Bank"];
  return ways.filter(Boolean).join(", ") || "Not set yet";
}

async function Rules() {
  const { reservation_fee_type, reservation_fee_value, hold_hours } = await getShop();
  const fee = reservation_fee_type === "fixed" ? formatPeso(reservation_fee_value) : `${reservation_fee_value}%`;
  return `${fee} to reserve, ${hold_hours} ${hold_hours === 1 ? "hour" : "hours"} to pay`;
}

async function Team() {
  const { isOwner } = await getShop();
  const [team, { people }, invites] = await Promise.all([getTeam(), getLimits(), isOwner ? getInvites() : undefined]);
  return teamCount(team.length, people, invites?.length);
}

async function Plan() {
  const { subscription } = await getShop();
  const { status, trial_ends_at, current_period_end, plan } = subscription;
  if (status === "trial") return `Free until ${formatDate(new Date(trial_ends_at!))}`;
  if (status === "active") return `${plan.name}, paid until ${formatDate(new Date(current_period_end!))}`;
  return "Pay to keep your shop open";
}

/** Only on a plan that has them. The Plan page tells what other plans have. */
async function PlanExtras() {
  const { has, brand_color, brand_button_color } = await getShop();
  const branches = has.multi_branch ? (await getBranches()).length : 0;
  return (
    <>
      {has.custom_branding && (
        <RowLink
          href="/dashboard/more/colors"
          icon="colors"
          title="Your colors"
          text={brand_color || brand_button_color ? "Your own colors" : "RentaKo's colors"}
        />
      )}
      {has.multi_branch && (
        <RowLink
          href="/dashboard/more/branches"
          icon="location"
          title="Branches"
          text={branches ? `${branches} ${branches === 1 ? "branch" : "branches"}` : "None yet"}
        />
      )}
    </>
  );
}

/** Everything about renters is in there, so only for the owner. */
const Data = async () =>
  (await getShop()).isOwner && (
    <RowLink href="/dashboard/more/data" icon="download" title="Your data" text="Download it, or close your shop" />
  );

const RentaKoAdmin = async () =>
  (await isSuperAdmin()) && <RowLink href="/admin" icon="lock" title="RentaKo admin" text="All shops and their plans" />;

async function Account() {
  const { name, email } = await getUser();
  return (
    <>
      <p className="font-semibold">{name}</p>
      <p className="text-row break-words text-grey">{email}</p>
    </>
  );
}

const wait = (part: React.ReactNode) => <Suspense>{part}</Suspense>;

export default function Page() {
  return (
    <PageFrame title="More">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="flex min-h-24 items-center gap-4 rounded-card border border-line bg-white p-4 sm:p-5">
            {wait(<ShopCard />)}
          </section>
          <section className="overflow-hidden rounded-card border border-line bg-white">
            <h2 className="sr-only">Settings</h2>
            <ul className="divide-y divide-line">
              <RowLink href="/dashboard/more/details" icon="settings" title="Shop details" text={wait(<City />)} />
              <RowLink href="/dashboard/more/payments" icon="payment" title="How renters pay" text={wait(<Payments />)} />
              <RowLink href="/dashboard/more/rules" icon="bookings" title="Booking rules" text={wait(<Rules />)} />
              {wait(<PlanExtras />)}
              <RowLink href="/dashboard/more/team" icon="team" title="Team" text={wait(<Team />)} />
              <RowLink href="/dashboard/reports" icon="reports" title="Reports" text="Earnings and bookings" />
              <RowLink href="/dashboard/plan" icon="plan" title="Plan" text={wait(<Plan />)} />
              {wait(<Data />)}
              {wait(<RentaKoAdmin />)}
            </ul>
          </section>
        </div>
        <section className="rounded-card border border-line bg-white p-4 sm:p-5">
          <div className="mb-4 min-h-11">{wait(<Account />)}</div>
          <div className="flex flex-wrap gap-3">
            <form action={logOut}>
              <SubmitButton look="second">Log out</SubmitButton>
            </form>
            {wait(<MessageRentaKo />)}
          </div>
          <LegalLinks className="mt-4 -mb-2 -ml-2 flex" />
        </section>
      </div>
    </PageFrame>
  );
}
