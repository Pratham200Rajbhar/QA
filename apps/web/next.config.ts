import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Turbopack does not follow npm workspace-hoisted packages across the
  // monorepo root lockfile boundary. Webpack handles hoisted node_modules
  // correctly. Switch to Turbopack dev-only by running: next dev --turbopack
};

export default nextConfig;

