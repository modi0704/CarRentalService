"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/button";
import { CarPicture } from "@/components/car-picture";
import { Field } from "@/components/field";
import { useNewest } from "@/components/newest";
import { Notice } from "@/components/notice";
import { SmallIcon } from "@/components/small-icon";
import { Steps } from "@/components/steps";
import { reserveCar } from "@/lib/booking/actions";
import { branchText } from "@/lib/booking/branch";
import { destinationSchema, renterSchema } from "@/lib/booking/schemas";
import type { RenterCar, ShopPage } from "@/lib/booking/shop";
import { carState, drives, payBefore, priceKey, quote, refundUntil, scopes, tripQuery } from "@/lib/booking/trip";
import { formatDateTime, fromManila } from "@/lib/date";
import { fieldErrors } from "@/lib/form";
import { formatPeso } from "@/lib/money";
import { toMobile } from "@/lib/rules";
import { CantReserve } from "../../../cant-reserve";
import { Lines } from "../../../lines";
import { MessageLink } from "../../../message-link";
import { PriceList } from "../../../price-list";
import { useRenter, type Renter } from "../../../renter";
import { TripBox } from "../../../trip-box";
import { useTrip } from "../../../use-trip";
import { IdPhoto } from "./id-photo";

const titles = ["Your trip", "Your details", "Check and reserve"];
type Errors = Record<string, string>;

export function BookForm({ shop, car, now }: { shop: ShopPage; car: RenterCar; now: Date }) {
  useNewest();
  const state = useTrip([car], now);
  const { trip } = state;
  const [renter, save] = useRenter();
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string>();
  const [ask, setAsk] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);

  // The step is in the page's address, so the phone's Back button goes one step back.
  // Nobody gets to a step before the ones in front of it are filled in.
  const mistakes = {
    1: () => problemsIn(destinationSchema.safeParse(renter)),
    2: () => ({
      ...problemsIn(renterSchema.safeParse(renter)),
      ...(renter.photo ? {} : { id_photo: "Add a photo of your ID." }),
    }),
  };
  const free = carState(car, trip, now) === "free";
  const filled = (step: 1 | 2) => !Object.keys(mistakes[step]()).length;
  const wanted = Number(useSearchParams().get("step") ?? 1);
  const [reached, setReached] = useState(1); // a refresh empties the form, so it starts over
  const may = Math.min(wanted, reached);
  const step = may >= 3 && filled(1) && filled(2) ? 3 : may >= 2 && filled(1) ? 2 : 1;
  const go = (to: number) => {
    const address = (at: number) => `?${tripQuery(trip)}&step=${at}`;
    if (wanted !== step) window.history.replaceState(null, "", address(step));
    window.history.pushState(null, "", address(to));
    setReached(Math.max(reached, to));
  };

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  }, [step]);

  // Goes to the first mistake each time the renter tries to go on.
  const [wrongAt, setWrongAt] = useState(0);
  useEffect(() => {
    if (!wrongAt) return;
    const first = document.querySelector<HTMLElement>("form [aria-invalid=true], form [data-invalid] button");
    first?.scrollIntoView({ block: "center" });
    first?.focus({ preventScroll: true });
  }, [wrongAt]);

  const price = quote(car, shop, trip);
  if (!price) return null; // every car has at least one price

  const showErrors = (found: Errors) => {
    setErrors(found);
    setWrongAt(Date.now());
  };

  const next = async () => {
    setProblem(undefined);
    setAsk(false);
    if (step < 3) {
      const found = mistakes[step as 1 | 2]();
      if (Object.keys(found).length) return showErrors(found);
      setErrors({});
      return go(step + 1);
    }
    const form = new FormData();
    const { photo, ...typed } = renter;
    const values = { ...typed, slug: shop.slug, car: car.id, price: priceKey(price) };
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    new URLSearchParams(tripQuery(trip)).forEach((value, key) => form.set(key, value));
    form.set("id_photo", photo!.file, "id.jpg");
    const result = await reserveCar(form).catch(() => ({ problem: "Not reserved yet. Check your internet, then try again." }));
    if ("done" in result && result.done) {
      // A full page load, so the ID photo doesn't stay in this phone's memory.
      window.location.replace(`/${shop.slug}/booking`);
      return new Promise<void>(() => {}); // keeps the button busy until then
    }
    setProblem(result.problem);
    setAsk("ask" in result && !!result.ask);
    if ("errors" in result && result.errors) {
      go(result.errors.destination ? 1 : 2);
      showErrors(result.errors);
    }
  };

  const field = (name: Exclude<keyof Renter, "photo">) => ({
    name,
    value: renter[name],
    error: errors[name],
    onChange: (e: { target: { value: string } }) => {
      save({ [name]: e.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: "" });
    },
  });

  const cut = payBefore(trip, shop.hold_hours, now);
  const refund = refundUntil(trip, shop, now);
  const carCard = (
    <div className="flex items-center gap-4">
      <CarPicture car={car} className="h-18 w-28 rounded-field" />
      <div className="min-w-0">
        <p className="text-card break-words">{car.name_model}</p>
        <p className="text-row break-words text-grey">{[shop.name, car.branch_name].filter(Boolean).join(", ")}</p>
      </div>
    </div>
  );

  return (
    <>
      <div className="on-brand bg-brand text-brand-text">
        <div className="mx-auto max-w-160 px-4 pt-4 pb-16 sm:px-6">
          {step === 1 ? (
            <Link href={`/${shop.slug}/cars/${car.id}?${tripQuery(trip)}`} className={back}>
              <SmallIcon name="next" className="size-4 rotate-180" />
              {car.name_model}
            </Link>
          ) : (
            <button type="button" onClick={() => window.history.back()} className={back}>
              <SmallIcon name="next" className="size-4 rotate-180" />
              {titles[step - 2]}
            </button>
          )}
          <h1 ref={top} tabIndex={-1} className="text-title outline-none">
            {titles[step - 1]}
          </h1>
          <div className="mt-1">
            <Steps now={step} of={3} />
          </div>
        </div>
      </div>
      <form action={next} noValidate className="mx-auto -mt-10 max-w-160 space-y-4 px-4 pb-12 sm:px-6">
        {!free && step > 1 && (
          <Card>
            <CantReserve shop={shop} car={car} trip={trip} now={now} problem={problem} />
          </Card>
        )}
        {step === 1 && (
          <Card>
            {carCard}
            <TripBox {...state} now={now} busy={car.busy} />
            {!free && <CantReserve shop={shop} car={car} trip={trip} now={now} problem={problem} />}
            <Field
              {...field("destination")}
              label="Where are you going?"
              maxLength={120}
              autoComplete="off"
              hint={trip.scope === "in_town" ? `Such as a place in or near ${shop.base_city}.` : "The city or town you're driving to."}
            />
          </Card>
        )}
        {step === 2 && (
          <Card>
            <Field {...field("name")} label="Full name" maxLength={80} autoComplete="name" hint="The same as on your ID." />
            <Field
              {...field("phone")}
              label="Mobile number"
              type="tel"
              inputMode="tel"
              maxLength={20}
              autoComplete="tel"
              hint="The shop uses this to reach you."
            />
            <Field
              {...field("contact")}
              label="Facebook or email"
              maxLength={120}
              autoCapitalize="none"
              hint="Optional. Another way to reach you."
            />
            <IdPhoto
              label={trip.drive === "self_drive" ? "Photo of your driver's license" : "Photo of a valid ID"}
              error={errors.id_photo || undefined}
              onChange={() => setErrors({ ...errors, id_photo: "" })}
            />
          </Card>
        )}
        {step === 3 && (
          <>
            <Card>
              {carCard}
              <Summary
                onChange={() => go(1)}
                name="trip"
                lines={{
                  Pickup: formatDateTime(fromManila(trip.pickup)),
                  Return: formatDateTime(fromManila(trip.back)),
                  Trip: `${drives[trip.drive]}, ${scopes[trip.scope].toLowerCase()}`,
                  "Going to": renter.destination,
                  "Pick up at": branchText(car),
                }}
              />
            </Card>
            <Card>
              <Summary
                onChange={() => go(2)}
                name="details"
                lines={{ Name: renter.name, Mobile: toMobile(renter.phone), "Facebook or email": renter.contact, "ID photo": "Added" }}
              />
            </Card>
            {free && (
              <Card>
                <PriceList price={price} />
                <ul className="list-disc space-y-1 border-t border-line pt-3 pl-5 text-row text-grey">
                  <li>
                    {cut
                      ? `Pay the ${formatPeso(price.payNow)} before ${formatDateTime(cut)} to keep the car.`
                      : `You have ${shop.hold_hours} ${shop.hold_hours === 1 ? "hour" : "hours"} to pay the ${formatPeso(price.payNow)}.`}
                  </li>
                  <li>
                    {refund
                      ? `Cancel before ${formatDateTime(refund)} to get the ${formatPeso(price.payNow)} back.`
                      : `If you cancel, the ${formatPeso(price.payNow)} isn't returned.`}
                  </li>
                </ul>
              </Card>
            )}
          </>
        )}
        {problem && free && <Notice look="error">{problem}</Notice>}
        {ask && shop.messenger_url && (
          <MessageLink href={shop.messenger_url} className="w-full">
            Message the shop
          </MessageLink>
        )}
        {free && <SubmitButton className="w-full">{step === 3 ? "Reserve this car" : "Next"}</SubmitButton>}
        {free && step === 3 && (
          <p className="px-1 text-row text-grey">
            By reserving you agree that {shop.name} uses your details and ID photo for this booking. See the{" "}
            <Link href="/privacy#renters" target="_blank" className="underline underline-offset-4">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms#renters" target="_blank" className="underline underline-offset-4">
              Terms
            </Link>
            .
          </p>
        )}
      </form>
    </>
  );
}

const back = "-ml-1 inline-flex min-h-11 items-center gap-1.5 pr-3 text-left font-semibold";
const problemsIn = (result: ReturnType<typeof renterSchema.safeParse> | ReturnType<typeof destinationSchema.safeParse>): Errors =>
  result.success ? {} : fieldErrors(result.error);

const Card = ({ children }: { children: ReactNode }) => (
  <section className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-5">{children}</section>
);

function Summary({ name, lines, onChange }: { name: string; lines: Record<string, string>; onChange: () => void }) {
  return (
    <div>
      <Lines of={lines} />
      <button
        type="button"
        onClick={onChange}
        className="-mb-2 min-h-11 text-row font-bold text-brand-strong underline-offset-4 hover:underline"
      >
        Change {name}
      </button>
    </div>
  );
}
