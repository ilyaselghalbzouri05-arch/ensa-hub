import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ENSA Tanger Life",
    short_name: "ENSA Life",

    description:
      "La plateforme intelligente de la vie étudiante de l'ENSA Tanger.",

    start_url: "/",
    scope: "/",

    display: "standalone",

    background_color: "#F8FAFC",
    theme_color: "#155DFC",

    lang: "fr",
    dir: "ltr",

    categories: [
      "education",
      "productivity",
      "social",
    ],

    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],

    shortcuts: [
      {
        name: "Ressources et IA",
        short_name: "IA",
        url: "/academique",
      },
      {
        name: "Carte du campus",
        short_name: "Campus",
        url: "/campus",
      },
      {
        name: "Communauté",
        short_name: "Communauté",
        url: "/communaute",
      },
      {
        name: "Bien-être",
        short_name: "Bien-être",
        url: "/bien-etre",
      },
    ],
  };
}
