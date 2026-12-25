import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tifo Score — Клуб болельщиков",
  description:
    "Платформа комьюнити болельщиков: карта участника с QR, совместные просмотры, прогнозы на матчи и рейтинг фанатов.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0a0b0e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased selection:bg-red-600/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
