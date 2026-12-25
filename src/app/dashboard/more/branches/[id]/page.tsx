import type { Metadata } from "next";
import { Suspense } from "react";
import { AskFirst } from "@/components/ask-first";
import { Loading } from "@/components/loading";
import { removeBranch } from "@/lib/shop/actions";
import { cantSave } from "@/lib/shop/can-save";
import { getBranch } from "@/lib/shop/branches";
import { getShop } from "@/lib/shop/shop";
import { PageFrame } from "../../../page-frame";
import { Section } from "../../../settings-form";
import { getBranchCars } from "../cars";
import { BranchForm } from "../form";

export const metadata: Metadata = { title: "Branch" };

type Props = Pick<PageProps<"/dashboard/more/branches/[id]">, "params">;

const Name = async ({ params }: Props) => (await getBranch((await params).id)).name;

async function OneBranch({ params }: Props) {
  const [branch, cars, shop] = await Promise.all([getBranch((await params).id), getBranchCars(), getShop()]);
  const problem = cantSave(shop);
  return (
    <div className="max-w-2xl space-y-4">
      <BranchForm key={branch.id} branch={branch} cars={cars} viewOnly={problem} />
      {!problem && (
        <Section>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-card">Not using this branch anymore?</p>
            <div className="-ml-3 sm:-mr-3 sm:ml-0">
              <AskFirst
                button="Remove branch"
                title={`Remove ${branch.name}?`}
                text="Its cars and bookings stay. Those cars will have no branch."
                yes="Remove"
                no="Keep"
                action={removeBranch}
              >
                <input type="hidden" name="id" value={branch.id} />
              </AskFirst>
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}

export default function Page({ params }: Props) {
  return (
    <PageFrame
      title={
        <Suspense>
          <Name params={params} />
        </Suspense>
      }
      back={{ href: "/dashboard/more/branches", label: "Branches" }}
    >
      <Suspense fallback={<Loading rows={5} />}>
        <OneBranch params={params} />
      </Suspense>
    </PageFrame>
  );
}
