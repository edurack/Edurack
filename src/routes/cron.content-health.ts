// GET /cron/content-health with "Authorization: Bearer <CRON_SECRET>". Fails closed, returns counts only.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/cron/content-health")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
          return new Response("Unauthorized", { status: 401 });
        const { contentHealth } = await import("@/lib/content-health");
        const result = await contentHealth();
        return Response.json(result, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
