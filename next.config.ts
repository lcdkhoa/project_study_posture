import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false, // Avoid duplicate camera mount in strict mode dev
  // Fully static site (hosted on Vercel); there is no server
  output: "export",
};

export default nextConfig;
