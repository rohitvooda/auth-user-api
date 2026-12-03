# Use the account console and API

For local development, open the account console at **http://localhost:5173**. Register, sign in, verify your email, recover your account, and manage your profile there. Verification and reset links are printed in the API terminal when using local development email settings.

To send API requests directly and inspect responses, use the interactive Swagger page:

**http://localhost:5000/api/docs**

## 1. Register an account

1. Expand `POST /api/auth/register`.
2. Choose **Try it out**.
3. Enter a name, an email you have not used in this database, and a password of at least 8 characters (maximum 72 UTF-8 bytes).
4. Choose **Execute**. A `201` response means the account was created.

For local development, the API terminal prints a verification link. Copy the value after `token=` in that link.

## 2. Verify the email

1. Expand `POST /api/auth/verify-email` and choose **Try it out**.
2. Replace the example token with the copied verification token:

```json
{
  "token": "paste-the-verification-token-here"
}
```

3. Choose **Execute**. A `200` response means the account can sign in.

## 3. Sign in

1. Expand `POST /api/auth/login`.
2. Enter the same email and password; choose **Execute**.
3. In the response, copy `data.token`. This is the short lived access token.

## 4. Open your profile

1. At the top of Swagger, choose **Authorize**.
2. Paste the access token into the bearer token field and confirm.
3. Expand `GET /api/users/me`, choose **Try it out**, then **Execute**. The response should contain your safe profile fields.

You can now try `PATCH /api/users/me` with `{"name":"A New Name"}`. The API rejects fields such as `role` from ordinary users.

## 5. Try the admin routes

Admin endpoints return `403` for ordinary users. To promote a verified test account, run this in a separate terminal and type the confirmation it requests:

```powershell
npm run admin:promote -- alex@example.com
```

Sign in again so Swagger has a fresh access token, choose **Authorize** with that token, and try `GET /api/admin/users`.

## Local service checks

- API process: http://localhost:5000/
- Health: http://localhost:5000/api/health
- Database readiness: http://localhost:5000/api/ready
- Interactive API guide: http://localhost:5000/api/docs

The API terminal must stay running while you use these links. Do not use a production database for practice or tests.
