"use client";

import { useState, type ReactNode } from "react";
import { SmallIcon } from "./small-icon";

/** Small "Saved" message at the bottom. It fades out after 4 seconds. */
export function Toast({ at, children }: { at?: number; children: ReactNode }) {
  const [over, setOver] = useState<number>();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-20 flex justify-center lg:bottom-8">
      {at && at !== over && (
        <p
          key={at}
          onAnimationEnd={() => setOver(at)}
          className="toast flex items-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-white"
        >
          <SmallIcon name="check" className="size-5 text-yellow-500" />
          {children}
        </p>
      )}
    </div>
  );
}
