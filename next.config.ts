import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (base de datos local de desarrollo) carga WASM: no debe empaquetarse.
  serverExternalPackages: ["@electric-sql/pglite"],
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
