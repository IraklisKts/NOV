import type { MetadataRoute } from "next";

/**
 * Web app manifest: lets coaches install the app on Android (Chrome → Add to Home
 * screen) and iPhone (Safari → Share → Add to Home Screen). Static Greek text, as
 * the manifest is fetched without the user's locale.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ΝΟΒ Υδατοσφαίριση",
    short_name: "ΝΟΒ Πόλο",
    description: "Διαχείριση ομάδων και απόδοσης υδατοσφαίρισης του Ναυτικού Ομίλου Βουλιαγμένης",
    lang: "el",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#211452",
    theme_color: "#211452",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
