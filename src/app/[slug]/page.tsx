import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { Loading } from "@/components/loading";
import { getShopCars, getShopPage } from "@/lib/booking/shop";
import { Catalog } from "./catalog";
import { Footer } from "./footer";
import { MessageLink } from "./message-link";

type Props = PageProps<"/[slug]">;

/** Also what people see when the link is shared in Messenger or Facebook. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shop = await getShopPage((await params).slug);
  const title = shop.name;
  const description = `Rent a car in ${shop.base_city}. See which cars are free and reserve online.`;
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, images: shop.logo ?? undefined },
  };
}

async function Shop({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  const [shop, cars] = await Promise.all([getShopPage(slug), getShopCars(slug)]);
  return (
    <>
      <header className="on-brand bg-brand text-brand-text">
        <div className="mx-auto flex max-w-270 items-center gap-3 px-4 pt-5 pb-16 sm:px-6 lg:px-8 lg:pt-8">
          {shop.logo && (
            // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
            <img src={shop.logo} alt="" className="size-14 shrink-0 rounded-field bg-white object-contain" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-section font-extrabold break-words lg:text-title">{shop.name}</h1>
            <p className="text-row opacity-85">{shop.base_city}</p>
          </div>
          {shop.messenger_url && (
            <MessageLink href={shop.messenger_url} className="min-h-11! border-transparent px-4! text-row">
              Message
            </MessageLink>
          )}
        </div>
      </header>
      <div className="mx-auto -mt-10 max-w-270 space-y-4 px-4 sm:px-6 lg:px-8">
        {cars.length ? (
          <Catalog shop={shop} cars={cars} now={new Date()} />
        ) : (
          <EmptyState
            icon="cars"
            title={shop.takes_bookings ? "No cars here yet" : "Online booking is off right now"}
            text={shop.messenger_url ? "You can still message the shop." : "Please come back later."}
          />
        )}
      </div>
    </>
  );
}

const ShopFooter = async ({ params }: Pick<Props, "params">) => <Footer slug={(await getShopPage((await params).slug)).slug} />;

export default function Page({ params }: Props) {
  return (
    <main className="min-h-dvh">
      <Suspense
        fallback={
          <>
            <div className="h-32 bg-brand" />
            <div className="mx-auto -mt-10 max-w-270 px-4 sm:px-6 lg:px-8">
              <Loading rows={5} />
            </div>
          </>
        }
      >
        <Shop params={params} />
      </Suspense>
      <Suspense fallback={<Footer />}>
        <ShopFooter params={params} />
      </Suspense>
    </main>
  );
}
