import type { MetadataRoute } from "next";
import { BASE_PATH } from "@/constants/ocr-assets";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const icon = (name: string, sizes: string, purpose: "any" | "maskable") => ({
    src: `${BASE_PATH}/icons/${name}`,
    sizes,
    type: "image/png",
    purpose,
  });
  return {
    id: `${BASE_PATH}/`,
    name: "Question Scanner",
    short_name: "Question Scanner",
    description: "Scan textbook questions, extract the text on your device, and research the answers.",
    start_url: `${BASE_PATH}/`,
    scope: `${BASE_PATH}/`,
    display: "standalone",
    background_color: "#f4f5f4",
    theme_color: "#f4f5f4",
    categories: ["education", "productivity"],
    icons: [
      icon("icon-192.png", "192x192", "any"),
      icon("icon-512.png", "512x512", "any"),
      icon("maskable-192.png", "192x192", "maskable"),
      icon("maskable-512.png", "512x512", "maskable"),
    ],
  };
}
