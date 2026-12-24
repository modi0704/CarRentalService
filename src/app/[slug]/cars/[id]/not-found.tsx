"use client";

import { useParams } from "next/navigation";
import { ButtonLink } from "@/components/button";

export default function CarNotFound() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <div className="grid min-h-dvh place-items-center p-4 text-center">
      <div>
        <h1 className="text-title">This car can&apos;t be booked anymore</h1>
        <p className="mt-2 mb-6 text-grey">The shop may have other cars for your dates.</p>
        <ButtonLink href={`/${slug}`}>See all cars</ButtonLink>
      </div>
    </div>
  );
}
