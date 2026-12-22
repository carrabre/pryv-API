# Configuration reference

Copy `.env.example` to `.env.local`. The checked-in values are localhost or reserved
`example.com` placeholders. `NEXT_PUBLIC_*` values are built into the pages and are public. Everything
else stays on the server.

`pnpm dev` starts on `http://localhost:1147`. Every page except `/login` needs the wallet sign-in
below, the documentation included. Only `llms.txt` and `llms-full.txt` are public.

## Wallet sign-in

| Variable | Purpose | If it is missing |
| --- | --- | --- |
| `AUTH_SECRET` | Signs the session cookies. At least 32 characters: `openssl rand -base64 32` | Nobody can sign in. `NEXTAUTH_SECRET`, its former name, is still read |
| `NEXT_PUBLIC_THIRDWEB_CLIENT_ID` | Client ID of your Thirdweb project | The sign-in page cannot connect a wallet |
| `THIRDWEB_SECRET_KEY` | The server's own calls to Thirdweb | The server uses the client ID |
| `AUTH_ORIGIN` | Public address of the dashboard, for sign-in checks and redirects | `NEXT_PUBLIC_PLATFORM_URL`, then the address of the request |
| `AUTH_COOKIE_DOMAIN` | Shares the session cookie with every subdomain of this domain | Cookies belong to one host |

In production, set `AUTH_ORIGIN` or `NEXT_PUBLIC_PLATFORM_URL` to the public origin. Behind a reverse
proxy Next.js sees only the address it listens on, and redirects are built from this setting.

Set `AUTH_COOKIE_DOMAIN` only after confirming that every subdomain is controlled and trusted.

## Preview enforcement

Set `PRYV_REQUIRE_PREVIEW=true` on the TEE to require a signed preview receipt on direct chat
calls. The default accepts legacy clients without a receipt. The TEE rejects any supplied
receipt that is invalid, expired, scoped to another key or payer, or inconsistent with the
effective request. The playground always requires a current preview. Preview and chat are
billed separately: the TEE charges a fixed $0.05 for each successful preview. The playground shows this
fee (`lib/platform/pricing.ts`) and never buys another preview automatically.

Call `POST /v1/pii/preview` with the intended request, including reasoning. Review the returned
destination, sanitized content and context. After approval, copy `preview.previewReceipt`
unchanged into top-level `previewReceipt` on `POST /v1/chat/completions` under the same API key.
For MPP, prefix each path with `/mpp`, use the same payer principal and approve both payments
separately. A 402 is a challenge, not approval. On 409 `preview_required`, obtain fresh consent
before purchasing another preview. Never log the receipt, preview body, PII map or credentials.

## API services

| Variable | Purpose | If it is missing |
| --- | --- | --- |
| `NEXT_PUBLIC_PLATFORM_URL` | Address of this dashboard, in page metadata and samples | `http://localhost:1147` |
| `NEXT_PUBLIC_API_BASE_URL` | API origin displayed in docs and used by browser clients | Browser calls fail |
| `PRIVATE_API_BASE_URL` | API-key management proxy target | Keys cannot be managed |
| `PRIVATE_MPP_API_BASE_URL` | MPP playground proxy target | `PRIVATE_API_BASE_URL` |
| `PRIVATE_TEE_ENCLAVE_URL` | Target of the legacy subscription routes | `PRIVATE_API_BASE_URL` |
| `PRIVATE_API_TLS_SPKI_PIN`, `PRIVATE_MPP_TLS_SPKI_PIN`, `PRIVATE_TEE_TLS_SPKI_PIN` | Public key pin (`sha256//<base64>`) of the matching upstream. Set it to `transport.tlsSpkiSha256` of the signed release manifest whenever the upstream is a Nitro enclave. A pinned MPP or subscription service needs its own URL. An empty value is an error: leave the line out | Any certificate that is valid for the hostname is accepted, including one that the enclave's parent server obtains for itself |
| `NEXT_PUBLIC_MCP_URL` | Address of a separately deployed MCP server, shown in the docs. Pryv's enclave deployment runs none | `https://mcp.example.com/mcp` |
| `PRYV_TLS_MODE` | `prefer` also permits unpinned loopback HTTP in development. All dashboard HTTPS proxies require X25519MLKEM768 in both modes | `require`: hybrid TLS 1.3 only |
| `PRYV_REQUIRE_VERIFIED_INFERENCE` | `true` disables the playground form and MPP inference, because this dashboard has no client verifier | No restriction |
| `NEXT_PUBLIC_REQUIRE_VERIFIED_INFERENCE` | The same as a public build setting. One of the two is enough | No restriction |
| `TRAFFIC_OVERLOAD` | `true` answers `503` on `/api/subscribe*` | Off |

Any value other than `false` counts as `true` for the two verification flags. These controls cannot revoke downloaded clients or restrict direct calls to a separately hosted bearer API. Enforce the same policy at that service.

Use HTTPS service URLs without embedded credentials. For local development, the compatibility
policy accepts HTTP on loopback. The proxies refuse to work with `NODE_TLS_REJECT_UNAUTHORIZED=0`. Browser
requests negotiate TLS independently at the public origin.

`public/llms.txt`, `public/llms-full.txt`, `public/robots.txt` and `public/sitemap.xml` are fixed files
that name `example.com` hosts. No setting changes them, so replace the hosts before you deploy.

When running the two Pryv TEE services directly, point the API and subscription proxies at
Flask on `http://127.0.0.1:5001` and the MPP playground proxy at the Node payment gateway on port 3001.
Do not use port 5000 on a Mac: AirPlay listens there and answers 403.
The dashboard runs on port 1147. If you copied an older example to `.env.local`, change the port there and set
`PRIVATE_MPP_API_BASE_URL=http://127.0.0.1:3001`, then restart the dashboard.

## Optional integrations

| Variable | Purpose | If it is missing |
| --- | --- | --- |
| `NEXT_PUBLIC_ENABLE_ANALYTICS` | `1` loads Vercel Analytics | Off |
| `WORLD_ID_APP_ID`, `WORLD_ID_ACTION`, `WORLDCOIN_SECRET` | World App sign-in. The first begins with `app_`. The server does not enforce that a user verified | World App sign-in is unavailable |
| `POSTGRES_URL` | Database for `pnpm db:*` and the code of a former email sign-in, which no route offers any more | Nothing else needs it |
| `AUTH_DEBUG`, `NEXT_PUBLIC_AUTH_DEBUG`, `NEXT_PUBLIC_PII_DEBUG`, `NEXT_PUBLIC_PII_DEBUG_VERBOSE` | `1` logs event labels in development, never request payloads | Off |

Turn analytics on only after reviewing data collection, retention, user notice, and vendor terms. Do not
point development or CI at a production database.

This dashboard needs no Stripe setting: checkout and webhooks run in the backend. `NEXT_PUBLIC_TEE_ENCLAVE_URL`,
the `NEXT_PUBLIC_STRIPE_*` names, `NEXT_PUBLIC_DISABLE_STRIPE_LOGS` and
`NEXT_PUBLIC_GEMINI_METADATA_CACHE_TTL_MS` are read only by leftover code that no page uses.

## Build and scripts

| Variable | Purpose | Default |
| --- | --- | --- |
| `APP_HOST`, `PORT` | Address for `pnpm start`, `pnpm dev:multi` and `pnpm dev:clean`. `pnpm dev` ignores them | `localhost`, `1147` |
| `ANALYZE` | `true` writes a bundle report during `pnpm build` (`pnpm analyze`) | Off |
| `NEXT_EXPERIMENTAL_PPR` | `true` turns on partial prerendering, which needs a canary build of Next.js | Off |
| `PRYV_TEE_ROOT`, `PRYV_TEE_PYTHON`, `PRYV_TEST_TLS_ONLY` | [Check against a pryv-tee checkout](DEPLOYMENT.md#verify-a-local-pryv-tee-checkout) | `../pryv-tee`, its `.venv`, off |
| `BENCHMARK_*` | Options of `pnpm benchmark:routes` | See `scripts/benchmark-routes.mjs` |

## Mobile

`mobile/.env.example` holds the address of the dashboard that the launcher opens: `EXPO_PUBLIC_MOBILE_BASE_URL`,
or `EXPO_PUBLIC_WEB_API_BASE_URL` if the first is empty. HTTPS only, except on `localhost` in development. All
`EXPO_PUBLIC_*` variables are embedded in the application bundle and must be treated as public.
