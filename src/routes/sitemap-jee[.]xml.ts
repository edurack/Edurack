// src/routes/sitemap-jee[.]xml.ts — GET /sitemap-jee.xml
// JEE Main chapter-wise weightage pages (hub, subjects, chapters), most-repeated concepts, the JEE Main 2027 landing page and the published
// JEE Main 2027 resource pages. The weightage pages are static data; the resource pages come from the database.
import { createFileRoute } from "@tanstack/react-router";
import { jeeEntries, jeeLandingEntries, jeeResourceEntries, urlsetXml, xmlResponse } from "@/lib/sitemap-core";

export const Route = createFileRoute("/sitemap-jee.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return xmlResponse(urlsetXml([...jeeEntries(), ...(await jeeLandingEntries()), ...(await jeeResourceEntries())]));
        } catch (err) {
          // The exam guides are static. Keep them discoverable during a database
          // outage and retry dynamic pages soon, without caching an empty feed.
          console.error("[sitemap] dynamic jee entries unavailable", err);
          return xmlResponse(urlsetXml(jeeEntries()), "public, s-maxage=60");
        }
      },
    },
  },
});
