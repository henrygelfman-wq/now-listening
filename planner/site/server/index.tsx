import { createFileRoute } from "@tanstack/react-router";
import page from "../planner.html?raw";

// The planner is a plain page with its own scripts in public/. It holds no personal data; that loads from /api/data after sign-in.
export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: () =>
        new Response(page, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-planner": "1" },
        }),
    },
  },
});
