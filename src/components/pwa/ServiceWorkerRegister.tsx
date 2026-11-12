"use client";

import { useEffect } from "react";

// Registers the offline service worker in production builds only (dev would cache stale chunks)
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional; the app works without it
    });
  }, []);
  return null;
}
