import type { Metadata } from "next";
import localFont from "next/font/local";
import { AppShell } from "@/components/shell/app-shell";
import { THEME_BOOT_SCRIPT } from "@/lib/theme-boot";
import "./globals.css";

/*
 * design.md 4.1: Geist Sans and Geist Mono, loaded locally with no new dependency and no
 * remote fetch. These are the Geist files that ship inside the installed `next` package
 * (SIL Open Font License 1.1). If a Next.js upgrade moves them, the build fails loudly here.
 */
const geistSans = localFont({
  src: "../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  weight: "400 600",
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = localFont({
  src: "../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2",
  weight: "400 600",
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Nexora AI", template: "%s · Nexora AI" },
  description: "Multi-agent investment intelligence. Decision support only.",
  // No approved brand mark yet. An empty icon stops the browser requesting /favicon.ico.
  icons: { icon: "data:," },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the boot script may set data-theme before React hydrates.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
