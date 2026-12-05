import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // CV yükleme (en çok 5 MB) sunucu eylemiyle gider; varsayılan 1 MB yetmez.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Kaldırılan sayfaların eski adresleri.
  async redirects() {
    return [
      { source: "/temas/:path*", destination: "/ilgilendiklerim", permanent: false },
      { source: "/temas", destination: "/ilgilendiklerim", permanent: false },
      { source: "/takip", destination: "/ilgilendiklerim", permanent: false },
      { source: "/dogrulama", destination: "/ilanlar", permanent: false },
      { source: "/ilanlar/:id/paket", destination: "/ilanlar/:id", permanent: false },
    ];
  },
  // PDF üretimi Geist TTF dosyalarını çalışma anında okur; sunucusuz pakete katılmaları gerekir.
  // shortcut: Vercel'de doğrulanamadı (yerel `next start` ile çalışır); canlıda PDF boş/hatalı gelirse buraya bakın.
  outputFileTracingIncludes: {
    "/ilanlar": ["./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,Bold}.ttf"],
    "/ilanlar/**": ["./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,Bold}.ttf"],
    "/firmalar/**": ["./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,Bold}.ttf"],
    "/ilgilendiklerim": ["./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,Bold}.ttf"],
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
