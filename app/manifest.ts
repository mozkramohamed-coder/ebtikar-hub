import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منصة ابتكار",
    short_name: "ابتكار",
    description: "إدارة العملاء والمهام والحسابات في مكان واحد",
    lang: "ar",
    dir: "rtl",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#06044B",
    theme_color: "#06044B",
    icons: [
      { src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "مهمة جديدة", url: "/tasks?new=1" },
      { name: "تسجيل دفعة", url: "/money?new=1" },
      { name: "تسجيل مصروف", url: "/money/expenses?new=1" },
    ],
  };
}
