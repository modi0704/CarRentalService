import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="on-blue bg-blue-900 px-4 pt-6 pb-24 text-white sm:px-6 lg:flex lg:flex-col lg:p-12">
        <Link href="/" className="inline-flex min-h-11 items-center self-start text-section font-extrabold">
          RentaKo
        </Link>
        <div className="hidden lg:my-auto lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG */}
          <img src="/cars/toyota-vios.svg" alt="" width={480} height={300} className="w-full max-w-md" />
          <p className="mt-4 max-w-sm text-section">Your cars, bookings and payments in one place.</p>
        </div>
      </div>
      <main className="-mt-20 px-4 pb-12 sm:px-6 lg:mt-0 lg:grid lg:place-items-center lg:p-12">
        <div className="mx-auto w-full max-w-md rounded-card border border-line bg-white p-5 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
