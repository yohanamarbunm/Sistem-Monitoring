import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SISHUM | Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik" },
      {
        name: "description",
        content:
          "Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik: berita, media informasi, analisis tone, dan laporan.",
      },
      {
        property: "og:title",
        content: "SISHUM | Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik",
      },
      {
        property: "og:description",
        content: "Monitoring berita, media informasi, analisis tone, dan laporan kehumasan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
