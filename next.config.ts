import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["192.168.55.105", "localhost"],
  devIndicators: false,
};

export default nextConfig;
