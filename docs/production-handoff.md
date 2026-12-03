# Production handoff checklist

This guide prepares the authentication API for a company's deployment review. Passing the local build and integration tests does not certify the service for production. The company operating it must approve the security requirements, hosting design, retention policy, and recovery plan.

## What the project currently provides

- Account registration, email verification, sign-in, refresh-token rotation, logout, and password reset.
- User profile and password management.
- `USER` and `ADMIN` roles with admin user listing and management.
- A React account console, served by Express in production when `client/dist` exists.
- Swagger documentation at `/api/docs/` and readiness checks at `/api/health` and `/api/ready`.

This is an account and user-management service. It is not an OAuth/OIDC identity provider, organization/tenant manager, or full business administration suite. Confirm whether the company's clients need those capabilities before using this API as their identity platform.

## Configure each environment

Use separate PostgreSQL databases and unique secrets for development, CI, staging, and production. Never copy the local `.env` file into deployment. Configure the values from the deployment provider's secret manager:

| Setting | Production requirement |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Managed PostgreSQL connection string, restricted to the app's network and database role |
| `JWT_ACCESS_SECRET` | Secret random value, at least 32 characters |
| `JWT_REFRESH_SECRET` | Different secret random value, at least 32 characters |
| `APP_BASE_URL` | Public HTTPS URL used in verification and password-reset emails |
| `CLIENT_ORIGIN` | Exact public frontend origin; use a comma-separated allowlist only when required |
| `RESEND_API_KEY` | Resend API secret stored in the provider's secret manager |
| `EMAIL_FROM` | Sender address on a verified email domain |
| `TRUST_PROXY` | `true` only when exactly one trusted reverse proxy is in front of Express |

Do not send real credentials in chat, commits, issue reports, or screenshots. Rotate a secret through a controlled release if it is exposed.

## Build and release

1. Review the migration SQL and confirm its effect on the target database. Back up production data and verify a restore before changing schema.
2. Install locked dependencies with `npm ci` and build with `npm run build`.
3. Apply reviewed migrations with `npm run db:deploy` as a release step, before starting the new application version.
4. Start the API with `npm start` behind an HTTPS reverse proxy. The server serves the built console from the same origin when `client/dist` exists.
5. Set `APP_BASE_URL` and `CLIENT_ORIGIN` to the actual HTTPS origin. Verify the email provider's domain and test delivery using controlled test accounts.
6. Check `/api/health` and `/api/ready`, then test registration, verification, sign-in, refresh, logout, password reset, and an admin-only operation in staging.

The application no longer uses the old chat tables, and no migration removes them. This preserves existing records. The historical migration that created those tables remains in the migration history; a fresh database will therefore contain unused chat tables until the company approves a separate archive and cleanup plan.

## Operations and security review

- Configure managed PostgreSQL backups, retention, monitoring, and scheduled restore drills.
- The built-in rate limiter stores counters in process memory. Use a shared store before running multiple API instances.
- Configure centralized logs and alerting for failed startup, database readiness, email delivery, repeated authentication failures, and unexpected 5xx responses. Avoid logging passwords, tokens, or email-message contents.
- Promote the first administrator from a trusted deployment terminal using `npm run admin:promote -- user@example.com`; verify the account belongs to an authorized operator.
- Decide whether the business needs MFA, SSO/OIDC, tenant isolation, custom permissions, administrator audit history, data retention rules, or an incident-response process. These are not implemented by the current project.
- Have the company security owner review the deployment and test the service against its chosen security baseline before authenticating real customers.
