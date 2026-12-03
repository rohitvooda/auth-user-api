# Authentication & User Management REST API

A reusable authentication and user management API with a small React account console for trying the service locally. The console demonstrates registration, email verification, sign-in, account recovery, profile and password updates, and administrator user management. Other web, mobile, or desktop applications can use the same REST API.

## Stack

- Node.js 22.18+
- Express 5 using JavaScript ES modules
- PostgreSQL and Prisma ORM 7
- Zod validation, bcryptjs password hashing, and JWT access tokens
- Vitest and Supertest API integration tests
- React 19 and Vite account console

## Run locally

1. Install API and frontend dependencies with `npm install` from the repository root. The frontend is an npm workspace, so one install covers both packages.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`. Generate each JWT secret independently with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
3. Apply committed migrations with `npm run db:deploy`.
4. Start the API with `npm run dev`.
5. In a second terminal, start the frontend with `npm run client:dev`.

Open the account console at `http://localhost:5173`. The API listens on port 5000 by default. `GET /api/health` checks process health; `GET /api/ready` also checks PostgreSQL. Open the interactive API guide at `http://localhost:5000/api/docs`; the raw OpenAPI file is at `/api/openapi.yaml`.

For a same-origin production deployment, set `NODE_ENV=production`, run `npm run build`, then start the API with `npm start`. The server serves `client/dist` when that build exists. Put it behind an HTTPS reverse proxy and set `APP_BASE_URL` and `CLIENT_ORIGIN` to the public HTTPS origin. If the frontend is hosted separately, point it at the API origin and allow that exact origin in `CLIENT_ORIGIN`.

For a step-by-step first request, see [`docs/using-the-api.md`](docs/using-the-api.md).
For production configuration and release checks, see [`docs/production-handoff.md`](docs/production-handoff.md).

For local development, verification and password reset links are written to the API terminal. Production startup requires `RESEND_API_KEY`, `EMAIL_FROM`, and an HTTPS `APP_BASE_URL`. Email delivery uses Resend's email API. Local link logging is disabled in production.

## Authentication design

- Passwords are hashed with bcryptjs (12 rounds); password input is limited to bcrypt's 72 UTF-8 byte maximum.
- Access JWTs use `JWT_ACCESS_SECRET` and expire after 15 minutes by default.
- Refresh JWTs use a separate secret, default to 7 days, and are stored in PostgreSQL only as SHA-256 hashes. Browser clients receive them in an HttpOnly, SameSite Strict cookie; refresh tokens are not included in JSON responses.
- Refresh rotates the session token. Reuse of a previous token revokes that session. Password changes and password resets revoke all sessions.
- Email verification and password reset tokens are random, single use, time limited, and stored as hashes.
- Admin role checks load the current role from PostgreSQL. User controlled request fields cannot grant admin access.

## Endpoints

### Authentication

| Method | Route | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public; sends verification email |
| POST | `/api/auth/login` | Public; returns access JWT and sets refresh cookie |
| POST | `/api/auth/refresh` | Refresh cookie |
| POST | `/api/auth/logout` | Access JWT; revokes current refresh session |
| POST | `/api/auth/logout-all` | Access JWT; revokes all refresh sessions |
| POST | `/api/auth/verify-email` | Public one time token |
| POST | `/api/auth/resend-verification` | Public; generic response |
| POST | `/api/auth/forgot-password` | Public; generic response |
| POST | `/api/auth/reset-password` | Public one time token |
| GET | `/api/auth/me` | Access JWT |

### Account management

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/users/me` | Access JWT |
| PATCH | `/api/users/me` | Access JWT; name allowlist |
| PATCH | `/api/users/me/password` | Access JWT and current password |
| DELETE | `/api/users/me` | Access JWT and password confirmation |

### Administration

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/admin/users` | Admin; page, limit, search, role, sort, order |
| GET | `/api/admin/users/:id` | Admin |
| PATCH | `/api/admin/users/:id` | Admin; name and role allowlist |
| DELETE | `/api/admin/users/:id` | Admin; cannot delete self |

All route schemas, responses, and security requirements are documented in [`docs/openapi.yaml`](docs/openapi.yaml). Protected routes use `Authorization: Bearer <access-token>`.

Promote a verified account to admin from a trusted terminal with `npm run admin:promote -- user@example.com`. The command requires an exact confirmation. No public endpoint grants admin privileges.

## Tests and migrations

- `npm test` provisions and migrates the local `auth_user_api_test` database. It refuses to run against non-local PostgreSQL or a production environment.
- `npm run build` generates the Prisma client and builds the frontend console.
- `npm run db:migrate -- --name <migration_name>` creates a development migration. Review its SQL before applying it.
- `npm run db:deploy` applies committed migrations in staging or production.

Never point tests at production data. Test cleanup only removes the uniquely named account created by the integration test.

## Production operations

Set `NODE_ENV=production`, HTTPS `APP_BASE_URL`, allowlisted `CLIENT_ORIGIN`, separate JWT secrets, Resend credentials, and a managed PostgreSQL connection string. Apply migrations as a release step and run the API with `npm start`. TLS should terminate at a trusted proxy; set `TRUST_PROXY=true` only when exactly one trusted reverse proxy is in front of the service.

The included rate limiter uses in-memory storage. Multi-instance deployments need a shared rate limit store such as Redis. Configure monitoring, log aggregation, backups, and restore drills before treating a deployment as production-ready. Access tokens remain valid until their short expiry; refresh sessions are revoked immediately.
