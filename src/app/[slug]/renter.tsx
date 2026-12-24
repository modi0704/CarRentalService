"use client";

import { createContext, use, useState, type ReactNode } from "react";

/** What the renter typed. The photo is already made small. */
export type Renter = {
  destination: string;
  name: string;
  phone: string;
  contact: string;
  photo?: { file: Blob; url: string };
};

const empty: Renter = { destination: "", name: "", phone: "", contact: "" };
const Context = createContext<[Renter, (change: Partial<Renter>) => void]>([empty, () => {}]);
export const useRenter = () => use(Context);

/**
 * Keeps the details while the renter looks at another car, so a car that was just
 * taken doesn't mean typing everything again. Only in this open page's memory: it
 * is gone after reserving or closing, because it has a photo of an ID.
 */
export function RenterMemory({ children }: { children: ReactNode }) {
  const [renter, setRenter] = useState(empty);
  return <Context value={[renter, (change) => setRenter((old) => ({ ...old, ...change }))]}>{children}</Context>;
}
