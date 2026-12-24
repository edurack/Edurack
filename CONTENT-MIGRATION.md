# Edurack | Blog and resources migration

**Release 1 · 24 December 2026 · Edurack-main(9).zip**

The Supabase project **Eduracks Repo** already has the eight tables below. The production app has not been switched. Keep MongoDB running. Preserve both the original database and the Supabase staging schema.

**Do not rerun the original blog SQL.** Its TRUNCATE step clears the four destination tables. The migration in this patch is a record of the resource migration already applied to this project. Do not paste it into the SQL Editor again. No separate copy script from the earlier conversation is required for this batch.

## 1. Apply and check locally

Use PowerShell at the project root with Node 24 and npm. Save your existing changes first. Place the patch in Downloads. Run each command only if the previous one succeeded.

```powershell
git status --short
git switch -c migration/supabase-content
git apply --check "$HOME\Downloads\Edurack-Supabase-Content.patch"
git apply "$HOME\Downloads\Edurack-Supabase-Content.patch"
npm ci
npm run content:status
npm run content:check
npm run build
```

If you already extracted the changed-files archive into the project, skip both git apply commands. Use one installation method. Preserve your existing local .env, certificate and any uncommitted work.

The status command checks the target without opening MongoDB. Expect eight rows with RLS true and empty switched_at and final_rows. The check command reads the live Edurack database using the local connection that worked for your earlier copy. It builds temporary tables, compares them and rolls back. Only proceed after CHECK PASSED. Added and updated counts may be positive on a live site.

If the patch check fails, keep the original files intact. The common cause is a local change to package.json or package-lock.json. Compare the files before merging. Avoid force-applying the patch or replacing a newer file blindly.

## 2. Check the environment

| Setting | Local development or transfer | Hosting server |
| --- | --- | --- |
| MONGODB_URI | Keep the working connection to the source database | Keep for all other modules |
| SUPABASE_DB_URL | Keep the original Postgres session pooler connection for Eduracks Repo | Set the server-only Postgres connection to that same project |
| SUPABASE_CA_CERT | Local path to the certificate you used for the copy | Omit local Windows paths |
| SUPABASE_CA_PEM | Optional alternative to the path | Use the certificate contents, including BEGIN and END lines. Literal backslash-n line breaks also work |
| SUPABASE_SERVICE_ROLE_KEY | Keep the existing server secret for signed downloads | Required for private Storage links |
| SUPABASE_URL or VITE_SUPABASE_URL | Same Storage project as before | Keep existing project URLs |
| CRON_SECRET | Use for the scheduled publishing endpoint | Preserve the secret and scheduler configuration |

The local transfer needs a database account able to read the original mongo schema, use temporary tables, lock and update the eight targets, and update edurack_content.cutover. The app needs read access to the cutover marker and server-side read, insert and update privileges on the eight tables under their existing RLS rules. The database connection string differs from the Storage API key. Keep the database password, server key and Mongo connection out of client variables, Git and chat. TLS certificate checks stay enabled for remote databases.

Keep the existing Firebase settings, Storage buckets and public client configuration. Use npm ci and npm run build on the hosting provider. The npm lockfile and postbuild copy step include pg. The older bun.lock has not been regenerated.

**Optional full inventory** — run `npm run transfer:inventory` to compare every Mongo collection with the original Supabase mongo schema. It reads the documents in batches, prints counts only, and never changes either database. JSON differences can include date or ID serialization. This scan is not a consistent snapshot during live writes. Use it to investigate later migrations. It is not required to activate these eight tables.

## 3. Switch during a controlled maintenance window

1. Keep a backup and the previous release available. Build the patched release without sending live traffic to it. Do not push to a branch that automatically replaces production yet. Its content queries stay blocked until the final transfer commits.
2. Stop writes to the eight content collections from the old deployment and any other clients. Pause blog publishing jobs, imports, admin edits, visitor view tracking, previews and downloads. Pausing the editor alone is insufficient. If you cannot isolate those routes, use a brief maintenance window that still allows payment webhooks to reach the existing payment handler. Let in-flight writes finish.
3. In the same local project, run the following once while those writes remain paused.

```powershell
npm run content:cutover -- --writes-paused
npm run content:status
```

The flag acknowledges the pause. The script cannot pause hosting traffic for you. It checks the initial Supabase fingerprints, rejects missing IDs and older timestamps or counters, merges duplicate visitor pairs, and checks the final rows. It scans the source again before committing. If the data changed during transfer, the operation rolls back. It never updates MongoDB or the original Supabase snapshot.

4. Look for COMMITTED and a switched_at value and final_rows count on all eight rows. After a connection failure, check status before attempting anything else. If the rows are unsealed, resolve the reported issue while the previous release stays authoritative. If all are sealed, never repeat the transfer. If status is unclear, keep writers paused and reconcile first.
5. Promote the patched build. Keep the previous deployment from receiving content writes, including direct URLs and external cron requests. Verify the checks below, then resume content traffic and the scheduler on the new build. Keep MongoDB for the remaining modules.

## 4. Smoke tests and recovery

- Open /blog, a published article, its sidebar, /sitemap-blog.xml and /jee-main-2027. A draft or archived slug must be unavailable. Refresh the same published post and confirm the visitor count increases only once per new IP.
- Confirm admin login, draft creation, slug uniqueness, import preview, scheduling, publication, archive, restoration, and promo configuration. A previously published slug stays reserved.
- Test a signed-out and a signed-in blog download. Public data must not contain private object paths. Confirm the admin history receives the signed-in download.
- Test /free-resources and a JEE chapter. Preview and download the same JEE file twice. The two event types count separately, with repeat events suppressed for an hour.
- Check the dashboard, login, one practice session, and existing purchase access without making a real payment.

Before the transfer commits, the old site can continue using MongoDB. After commit, keep the old writers off. If a deployment fails, first fix the build or environment and promote the same release again. If new Supabase writes occurred, preserve them and reconcile them before any return to the old site. An application rollback alone cannot copy new edits or counters back. Never reset the marker or overwrite either database to resolve a mismatch.

## Verified snapshot

All 75 original staging counts match the supplied copy log, totalling 40,146 records. These counts describe that copy. They do not include later activity.

| Mongo collection | Supabase destination | Initial rows |
| --- | --- | ---: |
| blogPosts | blog_posts | 346 |
| blogSettings | blog_settings | 1 |
| blogPostViews | blog_post_views | 11,136 |
| blogDocumentDownloads | blog_document_downloads | 74 |
| resources | free_resources | 9 |
| resourceDownloads | resource_downloads | 45 |
| jeeResources | jee_resources | 15 |
| jeeResourceEvents | jee_resource_events | 55 |

There were 11,137 source view rows with zero missing slugs and 11,136 unique slug/IP pairs. All 13,176 hits matched per pair. The 336 published posts, 8 published free resources and 15 published JEE resources are a subset of the stored data. All 27 Storage references checked for published content were present. Free resources currently use a public bucket. The blog and JEE buckets are private. Bucket settings are unchanged.

## Scope of subsequent releases

The remaining 67 collections continue to use MongoDB. Blog callbacks, admin audit records and profile names in download reports still use their shared modules there. Supabase Storage and the existing mentor booking tables remain in place. For the next releases, switch questions, tests and practice together, then profiles, mentors and staff services, then purchases, payments and entitlements. Reconcile webhook event IDs, paid access and refunds in a test environment before changing payment traffic.

The original export stores Mongo dates and ObjectIds as JSON strings. Each later release needs its own type mapping, constraints and live reconciliation. Retire MongoDB only after the remaining reads, writes, cron tasks and scripts have moved and recovery is verified.

## Developer checks

Use `node --import tsx --test tests/*.test.ts` for the existing tests. The additional `npm run content:test` suite requires an empty disposable local PostgreSQL database named edurack_content_test on 127.0.0.1, NODE_ENV=test and a local SUPABASE_DB_URL in the test process. It creates fixture tables and test roles. Never point it at the real project. PostgreSQL is real in these tests. MongoDB data, Firebase identity and the framework handler wrapper use fixtures. Real account sign-in, signed URL delivery and deployment require the smoke tests above.
