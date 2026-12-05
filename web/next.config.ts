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
  // CV üretimi çalışma anında assets/fonts (Liberation Sans TTF) ve assets/cv-template dosyalarını okur; sunucusuz pakete katılmaları gerekir.
  // shortcut: Vercel'de doğrulanamadı (yerel `next start` ile çalışır); canlıda PDF/DOCX boş/hatalı gelirse buraya bakın.
  outputFileTracingIncludes: Object.fromEntries(["/ilanlar", "/ilanlar/**", "/firmalar/**", "/ilgilendiklerim"].map((r) => [r, ["./assets/fonts/*.ttf", "./assets/cv-template/**/*"]])),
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
