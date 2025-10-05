import type { NextConfig } from "next";

// Frontend configuration with Windows compatibility fixes
const nextConfig: NextConfig = {
  // Windows compatibility optimizations
  // Optimize for Windows file system
  webpack: (config, { dev }) => {
    if (dev) {
      // Reduce file system polling for better Windows compatibility
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
      };
    }
    return config;
  },
};

export default nextConfig;
