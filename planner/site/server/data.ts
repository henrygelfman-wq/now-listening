import { createFileRoute } from "@tanstack/react-router";
import { readData, writeData } from "../../lib/planner.server";

export const Route = createFileRoute("/api/data")({
  server: {
    handlers: {
      GET: ({ request }) => readData(request),
      POST: ({ request }) => writeData(request),
    },
  },
});
