"use client";

import { useId, type ReactNode } from "react";
import { SubmitButton } from "./button";
import { usePopUp } from "./pop-up";

/** A button that asks "Are you sure?" before it sends the form. */
export function AskFirst({
  button,
  title,
  text,
  yes,
  no,
  action,
  children,
}: {
  button: string;
  title: string;
  text: string;
  yes: string;
  no: string;
  action: (form: FormData) => Promise<void>;
  /** Hidden fields the action needs. */
  children: ReactNode;
}) {
  const box = usePopUp();
  const id = useId();
  return (
    <>
      <button
        type="button"
        onClick={() => box.current?.showModal()}
        className="min-h-11 rounded-field px-3 text-row font-bold text-red hover:bg-red-100"
      >
        {button}
      </button>
      <dialog
        ref={box}
        aria-labelledby={id}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-sheet bg-white text-ink backdrop:bg-ink/50"
      >
        <form action={action} className="p-5">
          {children}
          <h2 id={id} className="text-section break-words">
            {title}
          </h2>
          <p className="mt-1 mb-5 text-grey">{text}</p>
          <div className="grid gap-2">
            <SubmitButton look="final">{yes}</SubmitButton>
            <button
              type="button"
              autoFocus
              onClick={() => box.current?.close()}
              className="min-h-12 rounded-field border border-field px-5 font-bold hover:bg-page"
            >
              {no}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
