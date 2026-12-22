import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/Login";
export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    returnTo: typeof search["returnTo"] === "string" ? search["returnTo"] : "/",
  }),
  head: () => ({
    meta: [
      { title: "Login | SISHUM" },
      { name: "description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:title", content: "Login | SISHUM" },
      { property: "og:description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
