import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/Settings";
export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Pengaturan | SISHUM" },
      {
        name: "description",
        content: "Pengaturan — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:title", content: "Pengaturan | SISHUM" },
      {
        property: "og:description",
        content: "Pengaturan — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
