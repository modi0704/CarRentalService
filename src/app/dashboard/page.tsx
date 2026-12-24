import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { getUser } from "@/lib/auth/user";
import { formatDate } from "@/lib/date";
import { PageFrame } from "./page-frame";

export const metadata: Metadata = { title: "Home" };

async function Greeting() {
  const { name } = await getUser();
  return <>Hi, {name.split(" ")[0] || "there"}</>;
}

async function Today() {
  await io(); // the date of this visit, not of the day the app was built
  return <>Today, {formatDate(new Date())}</>;
}

export default function Page() {
  return (
    <PageFrame
      title={
        <Suspense>
          <Greeting />
        </Suspense>
      }
      below={
        <Suspense>
          <Today />
        </Suspense>
      }
    >
      <EmptyState
        icon="home"
        title="Your account is ready"
        text="Setting up your shop comes next. Pickups, returns and receipts to check will show here."
      />
    </PageFrame>
  );
}
