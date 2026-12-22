import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Splash } from "@/components/splash";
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

/** شاشات الآيفون والآيباد: خلفية كحلية لحظة الفتح بدل الشاشة البيضاء، ثم تبدأ حركة الشعار */
const IOS_SCREENS = [
  [320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [420, 912, 3],
  [428, 926, 3], [430, 932, 3], [440, 956, 3], [744, 1133, 2], [768, 1024, 2], [810, 1080, 2], [820, 1180, 2], [834, 1194, 2], [1024, 1366, 2],
] as const;

export const metadata: Metadata = {
  title: { default: "منصة ابتكار", template: "%s · منصة ابتكار" },
  description: "إدارة العملاء والمهام والمالية في مكان واحد",
  applicationName: "ابتكار",
  appleWebApp: {
    capable: true,
    title: "ابتكار",
    statusBarStyle: "default",
    startupImage: IOS_SCREENS.map(([w, h, r]) => ({
      url: `/icons/start/${w * r}x${h * r}.png`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  },
  icons: { icon: "/icons/icon-192.png?v=2", apple: "/icons/apple-touch-icon.png?v=2" },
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
    <html lang="ar" dir="rtl" className={cairo.variable} suppressHydrationWarning>
      <body className="min-h-dvh font-sans">
        <Splash />
        {children}
      </body>
    </html>
  );
}
