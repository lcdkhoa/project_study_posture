import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import ServiceWorkerRegister from "@/components/pwa/ServiceWorkerRegister.tsx";

export const metadata: Metadata = {
  title: "Posture Guard",
  description:
    "Smart study posture monitoring and alerts (Personal & Classroom) / Hệ thống nhận diện và cảnh báo tư thế ngồi học thông minh",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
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
