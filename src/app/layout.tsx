import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ControlaWeb",
  description: "Estoque, leilões e vendas pelo WhatsApp",
};

export const viewport: Viewport = {
  themeColor: "#17312c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-papel text-tinta">{children}</body>
    </html>
  );
}
