import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "DIDI GROWTH OS", template: "%s · DIDI GROWTH OS" },
  description: "AI-powered freelance media buying & client operations assistant.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#101B35" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
