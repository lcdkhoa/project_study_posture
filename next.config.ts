import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false, // Avoid duplicate camera mount in strict mode dev
  serverExternalPackages: [],
  // Self-contained server in .next/standalone, used by start-local and the desktop app
  output: "standalone",
  outputFileTracingRoot: process.cwd(),
  // No next/image in this app: keep native sharp binaries and the TS compiler out of the bundle
  outputFileTracingExcludes: {
    "*": ["node_modules/@img/**", "node_modules/sharp/**", "node_modules/typescript/**"],
  },
};

export default nextConfig;
