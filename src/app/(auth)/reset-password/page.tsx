import type { Metadata } from "next";
import { NewPasswordForm } from "./form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default function Page() {
  return <NewPasswordForm />;
}
