import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bound build worker concurrency to avoid OOM in memory-constrained environments.
  experimental: {
    cpus: 4,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
