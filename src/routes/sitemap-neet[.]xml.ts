// src/routes/sitemap-neet[.]xml.ts — GET /sitemap-neet.xml
// Chapter-wise weightage pages, free tools, paper analysis, topics, printable sheets.
import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/lib/mongo";
import { blueprintEntries, seoEntries, sheetEntries, urlsetXml, xmlResponse } from "@/lib/sitemap-core";

export const Route = createFileRoute("/sitemap-neet.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const sheets = await sheetEntries(await getDb());
          return xmlResponse(urlsetXml([...blueprintEntries(), ...seoEntries(), ...sheets]));
        } catch (err) {
          // The exam guides are static. Keep them discoverable during a database
          // outage and retry dynamic pages soon, without caching an empty feed.
          console.error("[sitemap] dynamic neet entries unavailable", err);
          return xmlResponse(urlsetXml([...blueprintEntries(), ...seoEntries()]), "public, s-maxage=60");
        }
      },
    },
  },
});
