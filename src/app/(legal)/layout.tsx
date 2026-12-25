import Link from "next/link";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="on-blue bg-blue-900 px-4 pt-6 pb-20 text-white sm:px-6">
        <div className="mx-auto max-w-180">
          <Link href="/" className="inline-flex min-h-11 items-center text-section font-extrabold">
            RentaKo
          </Link>
        </div>
      </div>
      <main className="mx-auto -mt-14 max-w-180 px-4 pb-12 sm:px-6">
        <article className="space-y-8 rounded-card border border-line bg-white p-5 sm:p-8">{children}</article>
      </main>
    </>
  );
}
