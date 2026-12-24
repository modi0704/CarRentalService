"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { Toast } from "./toast";

const Done = createContext<(text: string) => void>(() => {});

/** Says what was just done, also when the button that did it is gone by then. */
export const useDone = () => use(Done);

export function DoneToast({ children }: { children: ReactNode }) {
  const [done, setDone] = useState<{ at: number; text: string }>();
  return (
    <Done value={(text) => setDone({ at: Date.now(), text })}>
      {children}
      <Toast at={done?.at}>{done?.text}</Toast>
    </Done>
  );
}
