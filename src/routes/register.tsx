import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/Register";
export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register | SISHUM" },
      { name: "description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:title", content: "Register | SISHUM" },
      { property: "og:description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
