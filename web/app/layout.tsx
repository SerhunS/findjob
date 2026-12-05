import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "@fontsource-variable/archivo/wdth.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "findjob", template: "%s · findjob" },
  description: "Bilgisayar ve yazılım mühendisleri için davetli, ücretsiz iş arama paneli.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Üst çubuk açıkta siyah, koyuda beyaz (ters çevrilmiş ink yüzeyi); meta değeri CSS değişkeni alamaz.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0E0E0F" }, // tokens-ok
    { media: "(prefers-color-scheme: dark)", color: "#FFFFFF" }, // tokens-ok
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ThemeProvider>
          {children}
          <Toaster position="bottom-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
