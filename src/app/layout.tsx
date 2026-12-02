import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Trend Radar — Daily Blendd × Tara Trends Product Intelligence",
  description:
    "Affiliate product discovery, explainable 100-point trend scoring, and short-video promotion workflow for Tara Trends and Daily Blendd.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
