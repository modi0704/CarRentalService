import { ButtonLink } from "@/components/button";
import { SmallIcon } from "@/components/small-icon";

/** Opens the shop's Messenger. */
export function MessageLink({ href, className, children }: { href: string; className?: string; children: string }) {
  return (
    <ButtonLink href={href} target="_blank" rel="noopener" look="second" className={className}>
      <SmallIcon name="message" className="size-4" />
      {children}
    </ButtonLink>
  );
}
