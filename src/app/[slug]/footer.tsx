import Link from "next/link";
import { Suspense } from "react";
import { LegalLinks } from "@/components/legal-links";
import { getShopPage } from "@/lib/booking/shop";

type Props = { params: Promise<{ slug: string }>; myBooking?: boolean };

async function Inside({ params, myBooking }: Props) {
  const { slug, own_look } = await getShopPage((await params).slug);
  return (
    <>
      {myBooking && (
        <Link
          href={`/${slug}/booking`}
          className="inline-flex min-h-11 items-center px-3 text-row font-bold text-brand-strong underline-offset-4 hover:underline"
        >
          My booking
        </Link>
      )}
      {!own_look && <p>Powered by RentaKo</p>}
      <LegalLinks renters className="flex justify-center" />
    </>
  );
}

export const Footer = (props: Props) => (
  <footer className="space-y-1 px-4 pt-8 pb-8 text-center text-small text-grey">
    <Suspense>
      <Inside {...props} />
    </Suspense>
  </footer>
);
