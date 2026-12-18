import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منصة ابتكار",
    short_name: "ابتكار",
    description: "إدارة العملاء والمهام والمالية في مكان واحد",
    lang: "ar",
    dir: "rtl",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F5F6FA",
    theme_color: "#06044B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "مهمة جديدة", url: "/tasks?new=1" },
      { name: "تسجيل دفعة", url: "/money?new=1" },
      { name: "المساعد الذكي", url: "/assistant" },
    ],
  };
}
