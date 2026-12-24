import type { Metadata } from "next";
import { ConfirmForm } from "./form";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default function Page() {
  return <ConfirmForm />;
}
