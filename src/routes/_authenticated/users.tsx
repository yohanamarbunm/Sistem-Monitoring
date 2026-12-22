import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/Users";
export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "User Management | SISHUM" },
      {
        name: "description",
        content: "User Management — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:title", content: "User Management | SISHUM" },
      {
        property: "og:description",
        content: "User Management — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
