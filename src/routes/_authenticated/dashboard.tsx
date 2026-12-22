import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/Dashboard";
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | SISHUM" },
      {
        name: "description",
        content: "Dashboard — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:title", content: "Dashboard | SISHUM" },
      {
        property: "og:description",
        content: "Dashboard — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
