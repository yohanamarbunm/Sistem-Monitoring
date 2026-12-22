import { createFileRoute } from "@tanstack/react-router";
import Screen from "@/features/sikom/ResetPassword";
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset Password | SISHUM" },
      { name: "description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:title", content: "Reset Password | SISHUM" },
      { property: "og:description", content: "Secure account access for SISHUM monitoring." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Screen,
});
