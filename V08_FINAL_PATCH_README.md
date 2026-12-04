# Cloudflare One Consulting v0.8 — scan/reset, report naming/search, domain and version gap

Apply over the current v0.8 project. Existing Cloudflare config, package.json, package-lock.json, bindings, secrets and D1 records are not overwritten. All src/, test/, public/ and index.html are included (cumulative). The new 0004 migration is idempotent; report_names and report_preferences are created automatically when the report API/state first runs. If D1 initialization fails, execute migrations/0004_report_names.sql in D1 Console. Existing v0.7 scan_options and report_trash tables are still required.

- Scan clears existing result UI immediately; previous scan data remains in D1 for comparison. Results only reappear when a new compatible assessment completes. Reports cannot be emitted from outdated/currently running assessments. Existing PDFs remain available.
- Report filename popup: optional custom filename, `.pdf` automatically appended, last successful custom name remembered per authenticated user in D1. Blank/default button uses original default `Cloudflare Consulting Repoty_yyyy-mm-dd.pdf` (KST) without overwriting the last custom preference. UUID R2 path remains unchanged. Archive, trash, individual and ZIP downloads use persisted names; search filename or KST date/time and date range; select all selects visible results only.
- One company email domain required for settings save. Multi-domain legacy settings become unconfigured; enter one representative domain again. ADM-001 uses exact domain and explicit Super Administrator role; other roles not flagged. UI/server both enforce one domain.
- DEV-006/TUN-002: equal or higher than latest OS/product stable not flagged; old versions use 1–4 Low, 5–9 Medium, >=10 High, no release age criterion. Compact versions (single decimal patch) use version slots, calendar versions use 12 months/year. Large build numbers or nonzero fourth components use count of distinct confirmed higher stable releases, a lower bound when official history is incomplete, not numeric build subtraction. Severity per finding; grouped result highest severity. Older baseline rules with changed criteria excluded from weekly comparisons; unchanged rules still comparable. Fresh scan required after deployment.
- Gateway list collection reads count/items and detail/items API; null only counted as zero when explicit total_count=0; unnecessary count lookup skipped for lists not referenced by active Gateway policies, while unresolved referenced list remains partial. List type fallback used when supported. No false clearing of unresolved referenced counts.
- Local validation: Node 22.16 with --experimental-sqlite, 92/92 tests pass; syntax checks pass. Chromium UI integration blocked by environment ERR_BLOCKED_BY_ADMINISTRATOR; no production deployment or live Cloudflare API test.

PowerShell:
```
Expand-Archive -Path "$env:USERPROFILE\Downloads\Cloudflare_One_Consulting_v0.8_final_update.zip" -DestinationPath . -Force
npm.cmd test
npx.cmd cf deploy --dry-run
git add index.html src public test migrations/0004_report_names.sql V08_FINAL_PATCH_README.md
git commit -m "v0.8 Reset scan results and improve reports and version gap checks"
git push
```
