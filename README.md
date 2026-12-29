# Medora Pharmacy — Cassantra / Cloudflare Worker + D1

Complete replacement project for the existing pharmacy-demo-website Worker. No Vite/npm build is required. Keep your current Git repository and .git folder. Do NOT delete or recreate the existing D1 database.

## Existing deployment: install in this order

1. Cloudflare > D1 SQL Database > medora-pharmacy-db > Console. Run migrations/001_schema.sql. It creates missing tables; it does not drop or overwrite medicine rows. If this is a demo, optionally run migrations/002_optional_demo_seed.sql to add fictional license and pharmacist records.
   - Alternatively run `npx wrangler d1 execute medora-pharmacy-db --remote --file=migrations/001_schema.sql` (after step 2 and Wrangler login).
2. Open the extracted wrangler.jsonc. Replace REPLACE_WITH_EXISTING_D1_DATABASE_UUID with the existing database ID. Do not use account ID. Keep the exact name of the existing Worker if different. Keep the compatibility date at 2026-12-29.
3. Set a strong, unique admin password of at least 16 characters as an encrypted Cloudflare Worker secret named ADMIN_PASSWORD. Go to Workers & Pages > existing Worker > Settings > Variables and Secrets > Add > Secret. Never put this password in GitHub, wrangler.jsonc, frontend files, or chat. Alternative CLI: `npx wrangler secret put ADMIN_PASSWORD` (enter it interactively). Existing demo password medora123 is no longer valid. Username is admin.
4. Copy dist/, worker.js, wrangler.jsonc, migrations/, and .gitignore into the existing local repo root, replacing old project files. Keep .git. Do not replace the D1 UUID with the placeholder when copying; edit after copying. Commit and push. Existing Workers Git builds should use no build command, and deploy command `npx wrangler deploy`. No Vercel deployment is configured.
5. Verify /api/health and /api/medicines on the deployed site. Open #admin on the same origin, sign in, add a TEST medicine, verify it on the public page in another browser, update stock, delete the TEST record, sign out. Refresh and confirm session behavior. Check Audit history.
6. For CSV import, download the template inside the admin interface. Export from Excel as comma-separated UTF-8 CSV, matching name,category,form,quantity. Up to 200 rows per upload, append only; verify duplicates first. The import is validated before a transactional D1 batch.

## OPTIONAL R2 document/photo upload

Text records and medicine CRUD work without R2. To enable file upload, create an R2 bucket in the same account (check terms/billing first). Keep it PRIVATE; the Worker serves only files referenced in public license/pharmacist rows.
Add a second top-level config field after d1_databases (insert comma):
```json
"r2_buckets": [
  {"binding":"FILES","bucket_name":"medora-pharmacy-files"}
]
```
Redeploy. The admin license editor accepts PDF up to 5 MB; pharmacist editor accepts JPEG, PNG and WebP up to 5 MB. Only upload documents/photos authorized for public disclosure. Uploads are checked for format signatures, not malware scanned; scan before upload. Replaced/removed/unattached uploads are not automatically deleted from R2; administrators can review and remove unreferenced objects manually. No public R2 bucket URL is needed. A PDF is offered for download, not claimed to be government-verified.

## What is included

- Responsive existing Medora UI with D1-powered public licenses, pharmacists, store info and searchable medicine availability.
- Admin CRUD for medicines, licenses and pharmacists, store-info editing, CSV import, and recent audit records.
- Single admin account with password stored in Worker secret, server-side D1 sessions (8 hour expiry), HttpOnly/Secure/SameSite=Strict cookie, same-origin checks, per-IP login throttling, prepared SQL statements, required-field validation.
- Existing medicine table preserved — no DROP or destructive schema migration. Optional demo seed does not insert medicine rows because this deployment already has sample medicines.
- No hardcoded production/demo password. Password rotation invalidates old sessions because their token hashes are keyed with the secret.
- Sample branding and disclaimers deliberately remain. Real client deployment needs verified store identity, real public records, approved attachments, applicable official regulatory review, appropriate privacy/security review, verified business hours, backups and restoration testing, access policy, and operational checks. Single-admin design is for a small independently deployed pharmacy; no multiple-user roles/MFA, automated backups/retention policy, malicious-file scanning, XLSX parser, POS/billing synchronization, or guaranteed regulatory compliance.
- Validate deployed behavior in your actual Cloudflare account; local tests use SQLite and simulated Worker bindings.

## Daily client use

Open your live website /#admin, sign in as admin, and add/update/delete records. Sign out when finished. Data is stored centrally in D1. Use unique accounts and separate database/bucket/deployment per client. For production, prefer managed identity/MFA or professionally reviewed authentication; this example implements a single strong-password flow and baseline controls, not a security certification.
