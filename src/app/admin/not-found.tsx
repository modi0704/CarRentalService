import { ButtonLink } from "@/components/button";

/** For a shop that isn't there. People who aren't the RentaKo owner get the normal "Page not found". */
export default function NotFound() {
  return (
    <div className="px-4 py-24 text-center">
      <h1 className="text-title">This shop isn&apos;t here</h1>
      <p className="mt-2 mb-6 text-grey">The link may be old or incomplete.</p>
      <ButtonLink href="/admin">See all shops</ButtonLink>
    </div>
  );
}
