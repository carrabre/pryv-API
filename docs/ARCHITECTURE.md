# Architecture

## Scope

This repository is a client and management surface. It does not include an AI model gateway,
confidential-computing service, payment processor, MCP server, or production infrastructure.

```text
Browser
  |
  v
Next.js application
  |-- documentation and model pages (wallet sign-in needed)
  |-- wallet-authenticated management UI
  |-- server-side API proxy ----------> configured API service
  `-- server-side MPP proxy ----------> configured MPP service

Expo launcher ------------------------> configured HTTPS web application
```

The Next.js process is the trust boundary between browser-visible configuration and server-only
upstream URLs. Variables prefixed with `NEXT_PUBLIC_` and `EXPO_PUBLIC_` are not secrets.

## Authentication

Thirdweb verifies the wallet payload. The application issues a signed, HTTP-only session cookie
using `AUTH_SECRET`. `AUTH_ORIGIN` defines the trusted origin used for sign-in verification.
Cookies are host-only unless an explicit `AUTH_COOKIE_DOMAIN` passes hostname validation.

The code of a former email sign-in with a database is still in the repository, but no route offers it.
Leave `POSTGRES_URL` unset. Sessions of that time are only exchanged for a one-hour cookie.

## Data flow

Bearer playground and wallet management calls can go directly from the browser to the public API.
The dashboard's key-management, MPP and subscription routes forward to configured server-only upstreams
using the Node TLS policy. Proxy responses omit common infrastructure and cookie headers.
The backend must independently authorize every request; a client-side wallet state is not an
authorization decision.

The mobile workspace does not embed a WebView bridge. It validates a configured URL and opens the
system browser, so it does not copy cookies, OAuth results, or tokens into the native process.

## Optional integrations

World App sign-in and analytics are optional and off by default. Each integration introduces a separate
data processor and must be reviewed before it is enabled. Credits are paid on Stripe's checkout page, which
the backend opens. Thirdweb, which provides wallet sign-in, receives the wallet address at every sign-in.
