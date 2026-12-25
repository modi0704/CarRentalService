"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useActionState, type ComponentProps, type ReactNode } from "react";
import { SubmitButton } from "@/components/button";
import { useDone } from "@/components/done";
import { Notice } from "@/components/notice";

type Result = { problem?: string; done?: string };

/** One button that does one thing with the plan. It can also bring people to the payment page. */
export function Act({
  action,
  then,
  look,
  className,
  children,
  fields,
}: {
  action: (form: FormData) => Promise<Result>;
  /** Where to go when it's done. */
  then?: string;
  look?: ComponentProps<typeof SubmitButton>["look"];
  className?: string;
  children: ReactNode;
  fields?: Record<string, string | number>;
}) {
  const say = useDone();
  const router = useRouter();
  const [state, send] = useActionState(async (_: Result, form: FormData): Promise<Result> => {
    try {
      const result = await action(form);
      if (!result.done) return result;
      say(result.done);
      if (then) router.replace(then);
      return {};
    } catch (error) {
      unstable_rethrow(error); // going to another page is no problem
      return { problem: "That didn't work. Check your internet, then try again." };
    }
  }, {});
  return (
    <form action={send} className="space-y-3">
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton look={look} className={className}>
        {children}
      </SubmitButton>
      {state.problem && <Notice look="error">{state.problem}</Notice>}
    </form>
  );
}
