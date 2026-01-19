# JWT Bearer Token Exchange Demo

Simple demo showing a web app exchanging a Descope session JWT for a scoped token that an internal API validates and uses to return user-specific data.

## Prerequisites
- Node 18+ and npm
- Env vars set (dotenv supported):
  - `DESCOPE_PROJECT_ID`
  - `INTERNAL_API_CLIENT_ID`
  - Optional (for inbound app / custom domains): `DESCOPE_BASE_URL`, `OIDC_TOKEN_ENDPOINT`, `OIDC_ISSUER`, `OIDC_JWKS_URI`, `INTERNAL_API_CLIENT_SECRET`

## Setup
```bash
cd /Users/stevenbarash/Downloads/descope-jwt-bearer-sample-app-main
npm install

# Option A: .env file (same directory)
cat > .env <<'EOF'
DESCOPE_PROJECT_ID=your_project_id
INTERNAL_API_CLIENT_ID=your_internal_api_client_id
EOF

# Option B: export in shell
export DESCOPE_PROJECT_ID=your_project_id
export INTERNAL_API_CLIENT_ID=your_internal_api_client_id
```

## Run the servers
In two terminals:
```bash
# Internal API (port 3001)
npm run start:internal

# Web app (port 3000)
npm run start:web
```

## Demo flow (end-to-end)
1) Open http://localhost:3000.
2) Sign up/sign in with the embedded Descope component (projectId/baseUrl come from `/api/config`). On success the session JWT auto-fills; you can also paste one manually.
3) Click “Call Internal API”.
4) The web backend exchanges the session JWT via the JWT bearer grant, then calls `http://localhost:3001/api/user-data` with the returned access token.
5) You’ll see:
   - `userId`: the `sub` from the validated access token
   - `data`: mock products/role when we have a match
   - `message`: context when no mock data exists (still proving identity flow)

## How the JWT bearer flow works (with concrete requests)
Step A — Browser login → session JWT
- The `<descope-wc>` component signs in and emits a session JWT.
- The page keeps it in memory and shows it in the textarea (you can copy/paste).

Step B — Backend JWT bearer exchange
- POST to the configured token endpoint with URL-encoded body:
  - `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer`
  - `client_id=<INTERNAL_API_CLIENT_ID>`
  - `assertion=<session JWT from browser>`
- If `INTERNAL_API_CLIENT_SECRET` is set, the request uses `Authorization: Basic base64(client_id:secret)`; otherwise only the body is sent.
- Successful response returns `access_token` (RS256, issuer/JWKS set by your inbound app).

Step C — Backend → Internal API
- Call `Authorization: Bearer <access_token>` to `http://localhost:3001/api/user-data` (or `INTERNAL_API_URL` if overridden).
- Internal API verifies:
  - `issuer` matches `OIDC_ISSUER` or defaults to `https://api.descope.com/v1/apps/{projectId}`
  - `audience` matches `INTERNAL_API_CLIENT_ID`
  - JWKS from `OIDC_JWKS_URI` or default `https://api.descope.com/{projectId}/.well-known/jwks.json`
- If valid, it returns mock user data keyed by `sub`; otherwise 401 with details.

## Env vars and who uses them
- `DESCOPE_PROJECT_ID` — used by web backend to configure widget + validation defaults; used to build default issuer/JWKS.
- `DESCOPE_BASE_URL` — optional; changes widget base URL and default issuer/JWKS/token endpoint host.
- `OIDC_TOKEN_ENDPOINT` — optional; overrides the bearer grant endpoint.
- `OIDC_ISSUER` — optional; overrides expected issuer when validating access tokens.
- `OIDC_JWKS_URI` — optional; overrides JWKS location for access token validation.
- `INTERNAL_API_CLIENT_ID` — required; sent as bearer grant client_id and used as audience check in internal API.
- `INTERNAL_API_CLIENT_SECRET` — optional; if set, bearer grant uses HTTP Basic.
- `WEB_APP_PORT`, `INTERNAL_API_PORT`, `INTERNAL_API_URL` — optional; change ports or internal API target (e.g., remote service).

## Verify the flow quickly
- Start both servers (`npm run start:internal` and `npm run start:web`).
- Sign in; confirm textarea auto-fills a session JWT.
- Click “Call Internal API”; expect exchange status pill → success, internal API pill → success.
- Response shows `userId` plus mock data when `sub` matches known IDs.

## Mock data
Defined in `internal-api/server.js`:
- `U2oLmBx`: products `Enterprise Suite`, `Analytics`, role `admin`
- `U2oLmBy`: products `Basic Plan`, role `viewer`

All other users still see their `userId` echoed with a message indicating no mock data, proving identity flows through.

## Notes and troubleshooting
- Env vars are required; startup will throw if missing.
- Token validation enforces issuer, audience, RS256 with JWKS (issuer/jwks/token endpoint are overridable for inbound app URLs).
- JWT bearer exchanges must use the `/oauth2/v1/apps/token` endpoint on an inbound app that has External Token Management (external token validation) enabled for your issuer/JWKS. The standard `/oauth2/v1/token` endpoint only supports code/refresh/client_credentials and will return `grant_type` errors for JWT bearer. If the feature is disabled for your tenant, request it from Descope support.
- If token exchange fails, the web app returns 502 with details; check your `INTERNAL_API_CLIENT_ID` and that the JWT is a valid Descope session token.
- Ports are configurable via `WEB_APP_PORT` and `INTERNAL_API_PORT` if needed. Internal API target can be overridden with `INTERNAL_API_URL` for the web app.

