import "a13n-ui/styles.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "a13n Console",
  referrer: "no-referrer",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="a13n-scrollbar">
      <body className="a13n-root">{children}</body>
    </html>
  );
}
