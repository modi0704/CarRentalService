"use client";

import { useEffect, useRef } from "react";
import { SubmitButton } from "@/components/button";
import { Notice } from "@/components/notice";
import { Toast } from "@/components/toast";
import type { FormState } from "@/lib/form";

/** What every settings form shares: errors, view-only mode, Save and "Saved". */
export function SettingsForm({
  state,
  action,
  viewOnly,
  save = "Save",
  keepChoices = false,
  children,
}: {
  state: FormState;
  action: (form: FormData) => void;
  /** Why it can only be looked at. */
  viewOnly?: string;
  save?: string;
  /** For a form with controlled choices: React resets a form after its action, and would show the first ones again. */
  keepChoices?: boolean;
  children: React.ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);

  // On a long form the mistake can be off the screen.
  useEffect(() => {
    if (state.errors) form.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid] input")?.focus();
  }, [state]);

  return (
    <form
      ref={form}
      action={action}
      onReset={keepChoices ? (e) => e.preventDefault() : undefined}
      noValidate
      className="max-w-2xl space-y-4"
    >
      {viewOnly && (
        <div className="rounded-card border border-line bg-white p-4">
          <Notice look="info">{viewOnly}</Notice>
        </div>
      )}
      <fieldset disabled={!!viewOnly} className="space-y-4">
        {children}
      </fieldset>
      {state.problem && <Notice look="error">{state.problem}</Notice>}
      {!viewOnly && <SubmitButton className="w-full sm:w-48">{save}</SubmitButton>}
      <Toast at={state.savedAt}>Saved</Toast>
    </form>
  );
}

export function Section({ title, text, children }: { title?: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="group flex flex-col gap-4 rounded-card border border-line bg-white p-4 sm:p-5">
      {(title || text) && (
        <div>
          {title && <h2 className="text-section">{title}</h2>}
          {text && <p className="mt-0.5 text-row text-grey">{text}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
