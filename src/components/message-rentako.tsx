import { getContact } from "@/lib/contact";
import { ButtonLink } from "./button";
import { SmallIcon } from "./small-icon";

/** Opens RentaKo's Messenger, or an email without one. Nothing while neither is filled in. */
export async function MessageRentaKo({ look = "second", className }: { look?: "second" | "text"; className?: string }) {
  const contact = await getContact();
  const href = contact?.messenger_url ?? (contact?.email && `mailto:${contact.email}`);
  if (!href) return null;
  return (
    <ButtonLink href={href} target="_blank" rel="noopener" look={look} className={className}>
      <SmallIcon name="message" className="size-4" />
      Message RentaKo
    </ButtonLink>
  );
}
