import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Klaster IPM Kabupaten/Kota",
  description: "Pengelompokan kabupaten/kota Indonesia berdasarkan indikator IPM dengan K-Means.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
