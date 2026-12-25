import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/loading";
import { requireAdmin } from "@/lib/admin/admin";
import { getContact } from "@/lib/contact";
import { PageFrame } from "../../dashboard/page-frame";
import { ContactForm } from "./form";

export const metadata: Metadata = { title: "Contact" };

async function Contact() {
  await requireAdmin();
  return <ContactForm contact={await getContact()} />;
}

export default function Page() {
  return (
    <PageFrame title="How people reach you" below="Shops, and renters with a question about privacy" back={{ href: "/admin", label: "Shops" }}>
      <Suspense fallback={<Loading rows={4} />}>
        <Contact />
      </Suspense>
    </PageFrame>
  );
}
