import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"], // latin-ext has the peso sign
});

export const metadata: Metadata = {
  title: { default: "RentaKo", template: "%s | RentaKo" },
  description: "Online booking for car rental shops in the Philippines.",
};

export const viewport: Viewport = {
  themeColor: "#12235a",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
