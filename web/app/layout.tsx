import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "localhost:3000";
  const protocol = headerStore.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    metadataBase: new URL(origin),
    title: "Lumen — 自动调色工作台",
    description: "从大师预设与 Codex 定制方案中选择最适合照片的调色。",
    openGraph: {
      title: "Lumen — 自动调色工作台",
      description: "一张照片，多种可能。",
      images: [{ url: `${origin}/og.png`, width: 1200, height: 630, alt: "Lumen 自动调色工作台" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Lumen — 自动调色工作台",
      description: "一张照片，多种可能。",
      images: [`${origin}/og.png`],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body>
    </html>
  );
}
