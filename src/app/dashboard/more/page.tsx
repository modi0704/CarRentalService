import type { Metadata } from "next";
import { Suspense } from "react";
import { SubmitButton } from "@/components/button";
import { logOut } from "@/lib/auth/actions";
import { getUser } from "@/lib/auth/user";
import { PageFrame } from "../page-frame";

export const metadata: Metadata = { title: "More" };

async function Account() {
  const { name, email } = await getUser();
  return (
    <>
      <p className="text-card">{name}</p>
      <p className="break-words text-grey">{email}</p>
    </>
  );
}

export default function Page() {
  return (
    <PageFrame title="More">
      <section className="rounded-card border border-line bg-white p-5">
        <div className="mb-5 min-h-12">
          <Suspense>
            <Account />
          </Suspense>
        </div>
        <form action={logOut}>
          <SubmitButton look="second">Log out</SubmitButton>
        </form>
      </section>
    </PageFrame>
  );
}
