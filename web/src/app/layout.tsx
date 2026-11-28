import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";

const pixel = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-pixel", display: "swap" });
const vt = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt", display: "swap" });

export const metadata: Metadata = {
  title: "Target Tribunal",
  description: "A courtroom for drug targets: AI investigators gather real evidence, a Bull and a Bear debate, a Judge rules.",
};

export const viewport: Viewport = { themeColor: "#0f0d1a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${pixel.variable} ${vt.variable}`}>
      <body>{children}</body>
    </html>
  );
}
