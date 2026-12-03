import type { Metadata, Viewport } from "next";
import { Unbounded, DM_Sans } from "next/font/google";
import "./globals.css";

const unbounded = Unbounded({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-unbounded" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

export const metadata: Metadata = {
  title: "Soundtwin — find your audio twin",
  description: "Your Wrapped said you have an audio twin. Find them and say hi. Unofficial; not affiliated with Spotify.",
};

export const viewport: Viewport = { themeColor: "#141414", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${unbounded.variable} ${dmSans.variable} grain min-h-dvh antialiased`}>{children}</body>
    </html>
  );
}
