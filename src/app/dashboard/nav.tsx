"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

/** Pages that are opened from More. */
const inMore = ["/dashboard/more", "/dashboard/plan", "/dashboard/reports"];

const items = [
  { href: "/dashboard", icon: "home", label: "Home" },
  { href: "/dashboard/bookings", icon: "bookings", label: "Bookings" },
  { href: "/dashboard/calendar", icon: "calendar", label: "Calendar" },
  { href: "/dashboard/cars", icon: "cars", label: "Cars" },
  { href: "/dashboard/more", icon: "more", label: "More" },
];

/** Bottom bar on phones, side menu on PCs. Shows at once, then marks the page you're on. */
export function Nav() {
  return (
    <Suspense fallback={<Menu path="" />}>
      <MenuHere />
    </Suspense>
  );
}

const MenuHere = () => <Menu path={usePathname()} />;

function Menu({ path }: { path: string }) {
  return (
    <nav
      aria-label="Main menu"
      className="fixed inset-x-0 bottom-0 z-10 bg-white pb-[env(safe-area-inset-bottom)] shadow-float lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r lg:border-line lg:p-4 lg:shadow-none"
    >
      <p className="hidden px-3 pt-2 pb-6 text-section font-extrabold text-blue-900 lg:block">RentaKo</p>
      <ul className="mx-auto grid max-w-lg grid-cols-5 lg:max-w-none lg:grid-cols-1 lg:gap-1">
        {items.map(({ href, icon, label }) => {
          const on = href === "/dashboard" ? path === href : (label === "More" ? inMore : [href]).some((one) => path.startsWith(one));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-field text-small font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-body ${
                  on ? "text-blue-700 lg:bg-blue-100" : "text-grey lg:hover:bg-page"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- small SVG */}
                <img
                  src={`/icons/${icon}.svg`}
                  alt=""
                  width={26}
                  height={26}
                  className={on ? "" : "opacity-55 grayscale"}
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
