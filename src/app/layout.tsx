import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { fontVariables } from "./fonts";
import "./globals.css";
import { Shell } from "@/components/shell/Shell";

export const metadata: Metadata = {
  title: { default: "FORME, your digital fitting studio", template: "%s, FORME" },
  description: "Dress a faceless mannequin with your proportions, keep your closet, and make fashion posters.",
  applicationName: "FORME",
  appleWebApp: { capable: true, title: "FORME", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#F8F8F7",
};

/** Pages are rendered per request: the content security policy gives every script a fresh nonce (src/proxy.ts). */
export const instant = false;

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en" className={fontVariables} data-appearance="porcelain" suppressHydrationWarning>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
