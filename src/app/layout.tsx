import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/instrument-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Lamplighter", template: "%s · Lamplighter" },
  description: "Watches your websites around the clock, tells you when one goes dark, and keeps your visitors informed.",
};
export const viewport: Viewport = { themeColor: "#e8ecef" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
