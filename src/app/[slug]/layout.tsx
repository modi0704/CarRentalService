import { RenterMemory } from "./renter";

export default function BookingLayout({ children }: LayoutProps<"/[slug]">) {
  return <RenterMemory>{children}</RenterMemory>;
}
