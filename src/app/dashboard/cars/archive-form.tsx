"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/button";
import { Notice } from "@/components/notice";
import { archiveCar, bringBackCar } from "@/lib/cars/actions";
import type { Car } from "@/lib/cars/cars";

/** No "Are you sure?" here: archiving can be undone any time. */
export function ArchiveForm({ car, onDone }: { car: Car; onDone?: (text: string) => void }) {
  const [problem, setProblem] = useState<string>();
  const archived = !!car.archived_at;

  async function send(form: FormData) {
    setProblem(undefined);
    const result = await (archived ? bringBackCar(form) : archiveCar(form));
    if (result) setProblem(result.problem);
    else onDone?.(archived ? "Car is back" : "Car archived");
  }

  return (
    <form action={send} className="space-y-2">
      <input type="hidden" name="id" value={car.id} />
      <SubmitButton look={archived ? "second" : "danger"} className="w-full">
        {archived ? "Bring back" : "Archive"}
      </SubmitButton>
      {problem ? (
        <Notice look="error">{problem}</Notice>
      ) : (
        <p className="px-2 text-center text-row text-grey">
          {archived
            ? "It counts toward your plan again."
            : "Renters won't see it, and it stops counting toward your plan. You can bring it back any time."}
        </p>
      )}
    </form>
  );
}
