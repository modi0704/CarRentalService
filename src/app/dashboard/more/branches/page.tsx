import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { Notice } from "@/components/notice";
import { SmallIcon } from "@/components/small-icon";
import { cantSave } from "@/lib/shop/can-save";
import { getBranches } from "@/lib/shop/branches";
import { getShop } from "@/lib/shop/shop";
import { NotInPlan } from "../../not-in-plan";
import { PageFrame } from "../../page-frame";
import { getBranchCars } from "./cars";

export const metadata: Metadata = { title: "Branches" };

const count = (cars: number) => `${cars || "No"} ${cars === 1 ? "car" : "cars"}`;

async function Branches() {
  const shop = await getShop();
  if (!shop.has.multi_branch)
    return (
      <NotInPlan
        title="More than one branch"
        text="Each branch has its own cars, and renters see where to pick them up."
        plan="Premium"
        isOwner={shop.isOwner}
      />
    );
  const [branches, cars] = await Promise.all([getBranches(), getBranchCars()]);
  const problem = cantSave(shop);
  if (!branches.length)
    return (
      <EmptyState
        icon="location"
        title="No branches yet"
        text="Add one for each place where renters pick up your cars."
      >
        {!problem && <ButtonLink href="/dashboard/more/branches/new">Add a branch</ButtonLink>}
      </EmptyState>
    );

  const nowhere = cars.filter((car) => !car.at).length;
  return (
    <div className="max-w-2xl space-y-4">
      <section className="rounded-card border border-line bg-white">
        <div className="flex items-center justify-between gap-4 p-4 sm:px-5">
          <h2 className="text-section">
            {branches.length} {branches.length === 1 ? "branch" : "branches"}
          </h2>
          {!problem && (
            <ButtonLink href="/dashboard/more/branches/new">
              <SmallIcon name="plus" className="size-4" />
              Add branch
            </ButtonLink>
          )}
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {branches.map(({ id, name, address }) => (
            <li key={id}>
              <Link href={`/dashboard/more/branches/${id}`} className="flex min-h-18 items-center gap-4 px-4 py-3 hover:bg-page sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{name}</span>
                  {address && <span className="block truncate text-row text-grey">{address}</span>}
                </span>
                <span className="shrink-0 text-row text-grey">{count(cars.filter((car) => car.at?.id === id).length)}</span>
                <SmallIcon name="next" className="size-4 text-grey" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {(nowhere > 0 || problem) && (
        <div className="space-y-3 rounded-card border border-line bg-white p-4">
          {problem && <Notice look="info">{problem}</Notice>}
          {nowhere > 0 && (
            <Notice look="info">
              {count(nowhere)} {nowhere === 1 ? "has" : "have"} no branch yet.
              {!problem && ` Open a branch to add ${nowhere === 1 ? "it" : "them"}.`}
            </Notice>
          )}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <PageFrame title="Branches" back={{ href: "/dashboard/more", label: "More" }}>
      <Suspense fallback={<Loading rows={3} />}>
        <Branches />
      </Suspense>
    </PageFrame>
  );
}
