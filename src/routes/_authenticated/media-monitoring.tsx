import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/MediaMonitoring";
export const Route = createFileRoute("/_authenticated/media-monitoring")({
  head: () => ({
    meta: [
      { title: "Monitoring Media Informasi | SISHUM" },
      {
        name: "description",
        content:
          "Monitoring Media Informasi — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:title", content: "Monitoring Media Informasi | SISHUM" },
      {
        property: "og:description",
        content:
          "Monitoring Media Informasi — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
