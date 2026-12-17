import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/app?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0310",
    theme_color: "#0b0310",
    lang: "en-GB",
    categories: ["social", "lifestyle"],
    prefer_related_applications: false,
    shortcuts: [
      { name: "Find your match", short_name: "Match", url: "/app/match", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Messages", short_name: "Messages", url: "/app/messages", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Safety Centre", short_name: "Safety", url: "/safety", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
