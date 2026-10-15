import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false, // Avoid duplicate camera mount in strict mode dev
  serverExternalPackages: [],
};

export default nextConfig;
