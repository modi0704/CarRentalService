import Link from "next/link";

const link = "inline-flex min-h-11 items-center px-2 text-row text-grey underline-offset-4 hover:underline";

export const LegalLinks = ({ renters, className }: { renters?: boolean; className: string }) => (
  <div className={className}>
    <Link href={renters ? "/privacy#renters" : "/privacy"} className={link}>
      Privacy
    </Link>
    <Link href={renters ? "/terms#renters" : "/terms"} className={link}>
      Terms
    </Link>
  </div>
);
