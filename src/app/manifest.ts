import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tifo Score — Клуб болельщиков",
    short_name: "Tifo Score",
    description: "Карта болельщика с QR, прогнозы и рейтинг фан-клуба",
    start_url: "/profile",
    display: "standalone",
    background_color: "#0a0b0e",
    theme_color: "#0a0b0e",
    lang: "ru",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
