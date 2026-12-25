"use client";

import Link from "next/link";
import { CarPicture } from "@/components/car-picture";
import { usePopUp } from "@/components/pop-up";
import type { Car } from "@/lib/cars/cars";
import { priceText } from "@/lib/cars/words";
import { ArchiveForm } from "./archive-form";

const row = "flex min-h-12 w-full items-center justify-center rounded-field border border-field px-5 font-bold hover:bg-page";

/** Slides up from the bottom on phones, sits in the middle on PCs. */
export function CarMenu({ car, onClose, onDone }: { car: Car; onClose: () => void; onDone: (text: string) => void }) {
  const box = usePopUp({ openNow: true });
  const close = () => box.current?.close();

  return (
    <dialog
      ref={box}
      aria-label={car.name_model}
      onClose={(e) => !e.currentTarget.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto mb-0 w-full max-w-md rounded-t-sheet bg-white text-ink backdrop:bg-ink/50 sm:mb-auto sm:rounded-sheet"
    >
      <div className="space-y-2 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center gap-4">
          <CarPicture car={car} className="h-15 w-24 rounded-field" />
          <div className="min-w-0">
            <p className="text-card break-words">{car.name_model}</p>
            <p className="text-row text-grey">
              {car.plate_number && <>{car.plate_number} · </>}
              {priceText(car)}
            </p>
          </div>
        </div>
        <Link href={`/dashboard/cars/${car.id}`} onClick={close} className={row}>
          Edit
        </Link>
        <Link href={`/dashboard/cars/new/details?like=${car.id}`} onClick={close} className={row}>
          Add another like this
        </Link>
        {!car.archived_at && (
          <Link href={`/dashboard/calendar/block?car=${car.id}`} onClick={close} className={row}>
            Block dates
          </Link>
        )}
        <ArchiveForm
          car={car}
          onDone={(text) => {
            close();
            onDone(text);
          }}
        />
        <button
          type="button"
          onClick={close}
          className="min-h-12 w-full rounded-field font-bold text-blue-700 hover:bg-page"
        >
          Close
        </button>
      </div>
    </dialog>
  );
}
