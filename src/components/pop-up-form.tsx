"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useId, useState, type ReactNode } from "react";
import type { FormState } from "@/lib/form";
import { SubmitButton } from "./button";
import { useDone } from "./done";
import { Notice } from "./notice";
import { usePopUp } from "./pop-up";

type Result = FormState | void;

/** A button that opens a small form. It closes when the action went well, and says so with "done". */
export function PopUpForm({
  button,
  buttonStyle,
  title,
  text,
  yes,
  yesLook = "main",
  no = "Close",
  done,
  action,
  children,
}: {
  button: ReactNode;
  buttonStyle: string;
  title: string;
  text?: ReactNode;
  /** Without this there is nothing to send, only to read. */
  yes?: string;
  yesLook?: "main" | "final";
  no?: string;
  done?: string;
  action: (form: FormData) => Promise<Result>;
  /** The fields, or only hidden ones. A function gets what went wrong and what was typed. */
  children?: ReactNode | ((state: FormState) => ReactNode);
}) {
  const router = useRouter();
  const box = usePopUp();
  const id = useId();
  const say = useDone();
  const [state, setState] = useState<FormState>({});

  useEffect(() => {
    if (state.errors) box.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid] input")?.focus();
  }, [state, box]);

  const send = async (form: FormData) => {
    const failed: FormState = { problem: "That didn't work. Check your internet, then try again." };
    const result = await action(form).catch((error) => {
      unstable_rethrow(error); // going to another page is no problem
      return failed;
    });
    if (result?.errors || result?.problem) return setState(result);
    box.current?.close();
    if (done) say(done);
  };

  return (
    // "contents": the closed dialog must not add space next to the button
    <div className="contents">
      <button
        type="button"
        onClick={() => {
          setState({});
          box.current?.showModal();
        }}
        className={buttonStyle}
      >
        {button}
      </button>
      <dialog
        ref={box}
        aria-labelledby={id}
        // After a problem the page behind it may be old. Not sooner, or the message could vanish with its button.
        onClose={() => state.problem && router.refresh()}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-sheet bg-white text-left text-ink backdrop:bg-ink/50"
      >
        <form action={send} noValidate className="space-y-5 p-5">
          <div>
            <h2 id={id} className="text-section break-words">
              {title}
            </h2>
            {text && <p className="mt-1 text-grey">{text}</p>}
          </div>
          {typeof children === "function" ? <div className="space-y-4">{children(state)}</div> : children}
          {state.problem && <Notice look="error">{state.problem}</Notice>}
          <div className="grid gap-2">
            {yes && <SubmitButton look={yesLook}>{yes}</SubmitButton>}
            <button
              type="button"
              autoFocus={yesLook === "final"}
              onClick={() => box.current?.close()}
              className="min-h-12 rounded-field border border-field px-5 font-bold hover:bg-page"
            >
              {no}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
