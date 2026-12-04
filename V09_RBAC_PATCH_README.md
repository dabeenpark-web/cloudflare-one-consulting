# COCP v0.9 RBAC update

Apply on top of v0.9. This patch keeps the UI/PDF version at v0.9.

## Required before deploying
- Cloudflare dashboard > Workers & Pages > cloudflare-one-consulting > Settings > Variables and Secrets: create the Secret `RBAC_BOOTSTRAP_ADMIN_EMAIL` with the exact email of the intended initial COCP administrator authenticated by Access. `cloudflare.config.ts` now declares this secret binding; do not commit the actual email or token in source. If the deployment tooling asks for a secret value, provide the same email.
- This is not a Cloudflare account administrator role. Only this explicit identity can bootstrap the first COCP administrator; the first arbitrary Access user never becomes admin automatically. Once at least one administrator exists the bootstrap secret does not override roles. Keep it configured for deployment; access policies still need to restrict authorized identities. If the intended admin already registered as user before the secret was configured, the next authenticated API request promotes them only if there is no administrator.
- Default for new users is `user`. Users are created from verified JWT email on their first authenticated API request (normally page load), not from untrusted request parameters. Email is normalized case-insensitively. Role changes take effect on subsequent requests; an operation authorized before a change may still complete. Existing Access sessions are not revoked by COCP role changes. Remove access in Access if a user must not log in.
- New tables `cocp_users` and `cocp_user_settings` are initialized automatically. If necessary, run `migrations/0006_users.sql` in D1 Console. No existing scan/report/audit records are deleted. Previous users are registered on next login, not imported from historical audit logs.

## Permissions
- Admin: all current functions, all logs, settings and user management.
- Document admin: view diagnosis and rule library; all report functions including creation, downloading, trash, restore and purge. No scan/reset/suppression, settings, users or logs.
- User: view diagnosis and rule library, active report names and timestamps only; cannot download, generate or mutate data, or access logs/settings/users. The service's automatic registration and activity update still run.
- API allowlist enforced after Access JWT verification, before routes. Unknown routes fail closed. A new API must be explicitly classified. Last admin cannot be demoted (SQL transaction condition). Changing default role affects future registrations only. Admin default is supported with a warning; this grants full control to each new Access user, so use carefully.
- User management and default-role changes and auto-registration are recorded in existing scan settings audit view. Role writes and audit rows are committed in the same D1 batch. Recent activity is updated at most about once per minute per active identity, including periodic polling.

## Validation
Existing 108 tests plus 7 RBAC tests pass (115 total); syntax checks and ZIP integrity checked. SQLite adapter tests cover role matrix, registration, bootstrap, persisted changes, default role, audit and migration. Not a live Access/D1 integration or browser E2E test. Review deployment secret and verify three separate test identities in production before providing to customers.
