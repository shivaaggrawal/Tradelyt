import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Traydelyt — NSE Market Replay & Paper Trading",
  description:
    "24/7 Indian Stock Market (NSE) historical chart replay and paper trading simulator for educational purposes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0b0f17] text-slate-200 antialiased"
      >
        {children}
      </body>
    </html>
  );
}
