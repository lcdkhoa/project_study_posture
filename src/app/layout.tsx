import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Posture Guard - Hệ Thống Giám Sát Tư Thế Học Tập & Lớp Học",
  description: "Hệ thống AI nhận diện và cảnh báo tư thế ngồi học thông minh (Cá nhân & Lớp học KHKT Pro)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="min-h-screen flex flex-col antialiased bg-slate-950 text-slate-100">
        {children}
      </body>
    </html>
  );
}
