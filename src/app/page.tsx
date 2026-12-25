import { Suspense } from "react";
import { ButtonLink } from "@/components/button";
import { LegalLinks } from "@/components/legal-links";
import { MessageRentaKo } from "@/components/message-rentako";

const cars = ["toyota-wigo", "toyota-fortuner", "mitsubishi-xpander"];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="on-blue bg-blue-900 text-white">
        <header className="mx-auto flex max-w-270 items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <span className="text-section font-extrabold">RentaKo</span>
          <ButtonLink href="/login" look="text" className="-mr-5 !text-white">
            Log in
          </ButtonLink>
        </header>
        <div className="mx-auto max-w-270 px-4 pt-10 pb-40 sm:px-6 lg:px-8 lg:pt-16 lg:pb-56">
          <h1 className="max-w-xl text-[2.25rem] leading-[1.15] font-extrabold lg:text-[3rem]">
            Online booking for car rental shops
          </h1>
          <p className="mt-4 max-w-md text-card font-medium text-blue-100">
            Your own booking page, no double-booked cars, and every payment in one place.
          </p>
          <ButtonLink href="/signup" className="mt-8">
            Create your account
          </ButtonLink>
        </div>
      </div>
      <div className="mx-auto -mt-28 grid w-full max-w-270 grid-cols-3 gap-2 px-4 pb-12 sm:gap-4 sm:px-6 lg:-mt-40 lg:px-8">
        {cars.map((car) => (
          <div key={car} className="rounded-card border border-line bg-white p-1 sm:p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG */}
            <img src={`/cars/${car}.svg`} alt="" width={480} height={300} className="w-full" />
          </div>
        ))}
      </div>
      <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-2 px-4 pb-8">
        <LegalLinks className="flex" />
        <Suspense>
          <MessageRentaKo look="text" className="min-h-11! px-3! text-row" />
        </Suspense>
      </footer>
    </div>
  );
}
