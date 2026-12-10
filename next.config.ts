import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components desligado: quase todas as telas dependem do login,
  // então renderização dinâmica é o comportamento esperado.
  experimental: {
    serverActions: {
      // fotos de produto enviadas pelo formulário
      bodySizeLimit: "20mb",
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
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
