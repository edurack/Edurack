// src/routes/sitemap-blog[.]xml.ts — GET /sitemap-blog.xml (published blog posts)
import { createFileRoute } from "@tanstack/react-router";
import { contentDb, docs } from "@/lib/content-db";
import { published } from "@/lib/blog-db";
import { SITE_URL } from "@/lib/seo";
import { sitemapUnavailable, toIsoDate, urlEntry, urlsetXml, xmlResponse } from "@/lib/sitemap-core";

export const Route = createFileRoute("/sitemap-blog.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const posts = await docs(
            await contentDb(),
            "select slug,updated_at,published_at from public.blog_posts where " + published,
          );
          const entries = posts.map((p) =>
            urlEntry(`${SITE_URL}/blog/${p.slug}`, toIsoDate(p.updatedAt ?? p.publishedAt), 0.6, "weekly"),
          );
          return xmlResponse(urlsetXml(entries));
        } catch (err) {
          return sitemapUnavailable("blog", err);
        }
      },
    },
  },
});
