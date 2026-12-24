import { ButtonLink } from "@/components/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center">
      <div>
        <h1 className="text-title">Page not found</h1>
        <p className="mt-2 mb-6 text-grey">The link may be wrong or the page may have moved.</p>
        <ButtonLink href="/">Go to the start page</ButtonLink>
      </div>
    </main>
  );
}
