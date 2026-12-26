import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "FORME, your digital fitting studio",
    short_name: "FORME",
    description: "Dress a faceless mannequin with your proportions, keep your closet, and make fashion posters.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8F8F7",
    theme_color: "#F8F8F7",
    categories: ["lifestyle", "fashion"],
    // Received by public/sw.js, read by src/lib/share.ts. Only installed apps in browsers that know it, such as Chrome on Android.
    share_target: {
      action: "/share", method: "POST", enctype: "multipart/form-data",
      params: { title: "title", text: "text", url: "url", files: [{ name: "files", accept: ["image/jpeg", "image/png", "image/webp"] }] },
    },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Lookbook", url: "/lookbook" },
      { name: "My clothes", url: "/wardrobe" },
      { name: "Import a fit", url: "/import" },
    ],
  };
}
