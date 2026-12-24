// src/routes/robots[.]txt.ts — serves GET /robots.txt
import { createFileRoute } from "@tanstack/react-router";

// The wildcard also applies to search and answer-engine crawlers. A separate
// agent group would override the shared exclusions for that particular bot.
const BODY = `User-agent: *
Allow: /

# Private / per-user areas — no search value
Disallow: /admin
Disallow: /mentor/
Disallow: /mentor-onboarding/
Disallow: /promoter
Disallow: /intern/
Disallow: /dashboard
Disallow: /notebook
Disallow: /pyq-drill
Disallow: /verify/
Disallow: /verify?
Disallow: /sold-test/
Disallow: /challenge/
Disallow: /api/
Disallow: /_server/
Disallow: /unsubscribe
Disallow: /profile
Disallow: /purchases
Disallow: /pay/
Disallow: /my-sessions
Disallow: /tickets
Disallow: /test/
Disallow: /test-result/
Disallow: /test-analysis/
Disallow: /lecture/
Disallow: /auth
Disallow: /forgot-password
Disallow: /cron/

Sitemap: https://www.edurack.in/sitemap.xml
`;

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(BODY, {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        }),
    },
  },
});
