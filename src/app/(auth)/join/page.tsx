import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";

export const metadata: Metadata = { title: "Join your team" };

/** Where invited people land. The invite itself is tied to their email. */
export default function Page() {
  return (
    <>
      <h1 className="text-title">Join your team</h1>
      <p className="mt-2 mb-6">
        Use the <strong>same email</strong> your shop owner invited. You&apos;ll see the invite after you log in.
      </p>
      <div className="grid gap-3">
        <ButtonLink href="/signup">Create your account</ButtonLink>
        <ButtonLink href="/login" look="second">
          I already have an account
        </ButtonLink>
      </div>
    </>
  );
}
