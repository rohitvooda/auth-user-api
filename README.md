# Authentication & User Management REST API

A REST API built with Node.js, Express 5, PostgreSQL, Prisma 7, and Zod. It provides account registration, email verification, login, short lived access tokens, rotating refresh sessions, password recovery, self service account management, and role protected administration. A React client and realtime direct messaging demo are also included.

## Requirements

- Node.js 22.18 or later
- PostgreSQL 15 or later
- npm

## Run locally

1. Install backend and client packages: `npm install` and `npm install --prefix client`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`. Generate different secrets with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
3. Apply committed migrations: `npm run db:deploy`.
4. Start the API with `npm run dev`.
5. In another terminal, start the optional web client with `npm run client:dev` and visit `http://localhost:5173`.

`GET /api/health` checks that the process is alive. `GET /api/ready` also checks PostgreSQL. The API defaults to port 5000.

During local development, account emails are written to the API terminal with their links so verification and reset flows can be tried without an email account. Production startup requires `RESEND_API_KEY`, `EMAIL_FROM`, and an HTTPS `APP_BASE_URL`. Email delivery uses Resend's email API. Do not enable development email logging in production.

## Authentication model

- Passwords are hashed with bcryptjs (12 rounds); plaintext passwords are never stored.
- Access JWTs use `JWT_ACCESS_SECRET`, default to 15 minutes, and are returned in the login response.
- Refresh JWTs use a separate secret, default to 7 days, and are stored only as SHA-256 hashes in PostgreSQL. Browser clients receive them through an HttpOnly, SameSite Strict cookie; the API never returns refresh tokens in JSON.
- Refresh requests rotate the token. Reuse of an old token revokes that session. Password changes and password resets revoke all sessions for the account.
- New accounts must verify their email before login. Verification and reset tokens are random, single use, time limited, and stored as hashes.
- Admin permissions are reloaded from PostgreSQL for every protected request; a client cannot grant itself a role.

## API routes

All request and response shapes are documented in [`docs/openapi.yaml`](docs/openapi.yaml).

### Auth

| Method | Route | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public; returns access token and sets refresh cookie |
| POST | `/api/auth/refresh` | Refresh cookie |
| POST | `/api/auth/logout` | Access token; revokes current refresh session |
| POST | `/api/auth/logout-all` | Access token; revokes all sessions |
| POST | `/api/auth/verify-email` | Public one time token |
| POST | `/api/auth/resend-verification` | Public; generic response |
| POST | `/api/auth/forgot-password` | Public; generic response |
| POST | `/api/auth/reset-password` | Public one time token |
| GET | `/api/auth/me` | Access token |

Protected routes use `Authorization: Bearer <access-token>`.

### Account and administration

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/users/me` | Access token |
| PATCH | `/api/users/me` | Access token; name allowlist |
| PATCH | `/api/users/me/password` | Access token and current password |
| DELETE | `/api/users/me` | Access token and password; hard deletes account |
| GET | `/api/admin/users` | Admin; supports page, limit, search, role, sort, order |
| GET | `/api/admin/users/:id` | Admin |
| PATCH | `/api/admin/users/:id` | Admin; name and role allowlist |
| DELETE | `/api/admin/users/:id` | Admin; cannot delete self |

Promote a verified account to admin from a trusted terminal: `npm run admin:promote -- user@example.com`. The command asks for an exact confirmation. No public API endpoint grants admin privileges.

### Realtime chat demo

The optional client also uses private direct conversations, persisted message history, online presence, typing indicators, and read receipts. Chat REST endpoints are mounted under `/api/chat`; Socket.IO requires an access JWT. Presence and typing are held in process memory, so use a shared Socket.IO adapter and shared rate limit store before horizontal scaling.

## Tests and build

- `npm test` provisions/migrates the dedicated `auth_user_api_test` database and runs API integration tests. It refuses to run integration tests against `auth_user_db`.
- `npm run build` generates the Prisma client and builds the optional React client.
- `npm run db:migrate -- --name <migration_name>` creates a development migration. Review the SQL before applying it. Use `npm run db:deploy` to apply committed migrations in staging/production.

Never point `DATABASE_URL` at production for tests. Test cleanup only removes the unique account created by the integration test from the dedicated test database.

## Production deployment notes

Set `NODE_ENV=production`, HTTPS `APP_BASE_URL`, allowlisted `CLIENT_ORIGIN`, both JWT secrets, Resend credentials, and a managed PostgreSQL connection string. Run `npm run db:deploy` as a release step and run the server with `npm start`. TLS should terminate at a trusted reverse proxy; set `TRUST_PROXY=true` only when exactly one trusted proxy sits in front of the application.

The included rate limiter uses an in-memory store. For multiple API replicas, configure a shared store (such as Redis) and a Socket.IO Redis adapter. Configure external monitoring, log aggregation, backups, restore drills, and deployment-specific alerts before treating a deployment as production-ready. Access tokens are short lived but remain valid until expiry after logout; refresh sessions are revoked immediately.
