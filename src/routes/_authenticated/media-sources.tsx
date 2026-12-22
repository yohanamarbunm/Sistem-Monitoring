import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/MediaSources";
export const Route = createFileRoute("/_authenticated/media-sources")({
  head: () => ({
    meta: [
      { title: "Sumber Media | SISHUM" },
      {
        name: "description",
        content: "Sumber Media — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:title", content: "Sumber Media | SISHUM" },
      {
        property: "og:description",
        content: "Sumber Media — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
