import type { Metadata } from "next";
import { LogInForm } from "./form";

export const metadata: Metadata = { title: "Log in" };

export default function Page() {
  return <LogInForm />;
}
