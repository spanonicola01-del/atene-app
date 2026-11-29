import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Lex", template: "%s · Lex" }, description: "Assistente per studi legali" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body className="h-dvh overflow-hidden">{children}</body>
    </html>
  );
}
