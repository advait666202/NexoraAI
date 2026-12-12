import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nexora AI",
  description: "Multi-agent investment intelligence. Decision support only.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
