import type { Metadata } from "next";
import { Suspense } from "react";
import { getShopLook } from "@/lib/booking/shop";
import { RenterMemory } from "./renter";

type Props = LayoutProps<"/[slug]">;

/** The shop's name, also when a car is gone. A Premium shop's logo is the small icon in the browser. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name, icon } = await getShopLook((await params).slug);
  return { ...(name && { title: { absolute: name } }), ...(icon && { icons: { icon, apple: icon } }) };
}

async function Look({ params, children }: Props) {
  const { look } = await getShopLook((await params).slug);
  return <div style={look}>{children}</div>;
}

/** Nothing shows before the shop's colors are known, so a page never starts in the wrong ones. */
export default function BookingLayout(props: Props) {
  return (
    <RenterMemory>
      <Suspense>
        <Look {...props} />
      </Suspense>
    </RenterMemory>
  );
}
