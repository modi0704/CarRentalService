"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/button";
import { Notice } from "@/components/notice";
import { reopenShop } from "@/lib/shop/actions";

export function Reopen() {
  const [{ problem }, action] = useActionState(reopenShop, {});
  return (
    <form action={action} className="grid gap-3">
      <SubmitButton look="second">Open my shop again</SubmitButton>
      {problem && <Notice look="error">{problem}</Notice>}
    </form>
  );
}
