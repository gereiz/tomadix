import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  // Pacotes só de servidor ficam fora do bundle (o standalone copia o que o tracer encontrar): menos código para compilar.
  serverExternalPackages: ["imapflow", "mailparser", "nodemailer", "@google/genai", "bcryptjs"],
  experimental: {
    optimizePackageImports: ["@xyflow/react"],
    // O middleware corta corpos acima de 10 MB; o filtro de vídeo do Estúdio aceita até 100 MB.
    middlewareClientMaxBodySize: "110mb",
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    // O Dockerfile define SKIP_TYPECHECK=1 (o typecheck roda localmente antes do push); o build local continua checando tipos.
    ignoreBuildErrors: process.env.SKIP_TYPECHECK === "1",
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000, // 30 dias de cache
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.pollinations.ai",
      },
      {
        protocol: "https",
        hostname: "raw.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    // Em desenvolvimento os chunks de /_next/static não têm hash no nome: com cache imutável o
    // navegador serviria código antigo depois de cada edição.
    if (process.env.NODE_ENV !== "production") return [];

    return [
      {
        // Cache imutável para assets estáticos em studio-references e visual-references
        source: "/:all*(svg|jpg|png|webp|avif)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Cache para assets do Next.js
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
