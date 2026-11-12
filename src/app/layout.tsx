import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister.tsx";

export const metadata: Metadata = {
  title: "AI Posture Guard",
  description: "Hệ thống AI nhận diện và cảnh báo tư thế ngồi học thông minh (Cá nhân & Lớp học KHKT Pro)",
};

// viewport-fit=cover lets the camera fill the notch area; components pad with env(safe-area-inset-*)
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="antialiased bg-slate-950 text-slate-100">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
