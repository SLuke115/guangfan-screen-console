import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "光帆映射 · 屏幕控制台 · 客户试用",
  description: "上传视频与图片，连接光帆映射屏幕，管理播放、轮播与循环。",
  other: { "codex-preview": "development" },
  icons: { icon: "/logo.jpg", shortcut: "/logo.jpg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <head><link rel="stylesheet" href="/cloud-style.css" /></head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
