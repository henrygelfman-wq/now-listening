import { createFileRoute } from "@tanstack/react-router";
import page from "../film.html?raw";

// Film Room is a plain page with its own scripts in public/filmroom/. It works signed out; progress syncs through /api/data after sign-in.
export const Route = createFileRoute("/film")({
  server: {
    handlers: {
      GET: () =>
        new Response(page, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-planner": "1" },
        }),
    },
  },
});
