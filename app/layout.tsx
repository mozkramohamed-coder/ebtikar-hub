import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const cairo = localFont({
  src: [
    { path: "./fonts/Cairo_400Regular.woff2", weight: "400" },
    { path: "./fonts/Cairo_500Medium.woff2", weight: "500" },
    { path: "./fonts/Cairo_600SemiBold.woff2", weight: "600" },
    { path: "./fonts/Cairo_700Bold.woff2", weight: "700" },
  ],
  variable: "--font-cairo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "منصة ابتكار", template: "%s · منصة ابتكار" },
  description: "إدارة العملاء والمهام والمالية في مكان واحد",
  applicationName: "ابتكار",
  appleWebApp: { capable: true, title: "ابتكار", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#06044B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
