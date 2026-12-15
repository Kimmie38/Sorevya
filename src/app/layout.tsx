import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Cinzel, Montserrat } from "next/font/google";
import { AgeGate } from "@/components/AgeGate";
import { InstallProvider } from "@/components/pwa/InstallProvider";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { ToastProvider } from "@/components/ui/Toast";
import { site } from "@/lib/site";
import "./globals.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}: Verified adult dating & social community in the UK`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  keywords: ["adult dating UK", "couples dating", "verified dating", "social community", "Sorevya"],
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/favicon.ico" }, { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: site.name,
    title: `${site.name}: Connect freely, explore together`,
    description: site.description,
    images: [{ url: "/brand/og-image.jpg", width: 1200, height: 630, alt: "Sorevya" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name}: Connect freely, explore together`,
    description: site.description,
    images: ["/brand/og-image.jpg"],
  },
  other: { rating: "adult" },
};

export const viewport: Viewport = {
  themeColor: "#0b0310",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${cinzel.variable} ${montserrat.variable}`} suppressHydrationWarning>
      <head>
        {/* Enables scroll-reveal styles only when JS runs, so content is never hidden without it */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body className="min-h-dvh overflow-x-clip font-sans">
        <InstallProvider>
          <ToastProvider>
            {children}
            <InstallBanner />
          </ToastProvider>
        </InstallProvider>
        <AgeGate />
      </body>
    </html>
  );
}
