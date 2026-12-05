import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["ioredis", "pg", "@electric-sql/pglite", "sharp"],
};

export default config;
