import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: the lab ships its demo analyses and keeps working when the API is down.
  output: "export",
  images: { unoptimized: true },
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
