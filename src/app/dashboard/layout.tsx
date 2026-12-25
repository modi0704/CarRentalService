import type { Metadata } from "next";
import { DoneToast } from "@/components/done";
import { Nav } from "./nav";

export const metadata: Metadata = { robots: { index: false } };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex">
      <Nav />
      <main className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-12">
        <DoneToast>{children}</DoneToast>
      </main>
    </div>
  );
}
