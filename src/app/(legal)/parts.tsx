import { Suspense, type ReactNode } from "react";
import { getContact } from "@/lib/contact";

export const link = "font-bold text-blue-700 underline underline-offset-4";

export const Top = ({ title, changed, children }: { title: string; changed: string; children: ReactNode }) => (
  <header>
    <h1 className="text-title">{title}</h1>
    <p className="mt-1 text-row text-grey">Last changed on {changed}</p>
    <p className="mt-4">{children}</p>
  </header>
);

export const Part = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-4 space-y-3">
    <h2 className="text-section">{title}</h2>
    {children}
  </section>
);

export const List = ({ of }: { of: ReactNode[] }) => (
  <ul className="list-disc space-y-2 pl-5">
    {of.map((one, i) => (
      <li key={i}>{one}</li>
    ))}
  </ul>
);

async function Reach() {
  const contact = await getContact();
  const { company, address, email, messenger_url } = contact ?? {};
  return (
    <div className="space-y-1">
      <p className="font-semibold">{company ?? "RentaKo"}</p>
      {address && <p>{address}</p>}
      {email && (
        <p>
          <a href={`mailto:${email}`} className={link}>
            {email}
          </a>
        </p>
      )}
      {messenger_url && (
        <p>
          <a href={messenger_url} target="_blank" rel="noopener" className={link}>
            {messenger_url.replace("https://", "")}
          </a>
        </p>
      )}
    </div>
  );
}

export const Contact = () => (
  <Part id="contact" title="How to reach us">
    <Suspense fallback={<p className="min-h-24" />}>
      <Reach />
    </Suspense>
  </Part>
);
