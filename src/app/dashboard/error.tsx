"use client";

import { SubmitButton } from "@/components/button";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto max-w-sm px-4 py-24 text-center">
      <h1 className="text-section">This page didn&apos;t load</h1>
      <p className="mt-1 mb-6 text-grey">Check your internet, then try again.</p>
      <form action={retry}>
        <SubmitButton>Try again</SubmitButton>
      </form>
    </div>
  );
}
