import type { Metadata } from "next";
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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen flex flex-col antialiased bg-slate-950 text-slate-100">
        {children}
      </body>
    </html>
  );
}
