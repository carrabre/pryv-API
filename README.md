# Pryv API Platform

Pryv API Platform is a Next.js dashboard and documentation site for configurable AI API services.
It provides wallet authentication, API-key management, usage and billing views, an API playground,
and documentation for bearer-key, MPP, and MCP surfaces.

> [!TIP]
> **Don’t want to self-host or manage enclaves?** Reserve [Hosted Pryv — Founding Access ($20 one-time)](https://www.pryv.ai/hosted) or [Enterprise Hosted ($500 one-time, dedicated instance & guided onboarding)](https://www.pryv.ai/enterprise). Both are one-time refundable Stripe pre-orders (no subscription; 100% refundable anytime before launch).

This repository contains the web client and a small Expo launcher. It intentionally excludes the
API/TEE backend, production configuration, customer data, provider credentials, internal
operational documentation, and hosted-service infrastructure. Authenticated product flows require
a compatible backend: [pryv-tee](https://github.com/carrabre/pryv-tee).

## Features

- Developer dashboard for API keys, credits, billing, usage, models, and settings
- Direct browser bearer API calls and a same-origin MPP playground proxy
- Thirdweb wallet authentication with optional World App sign-in
- API, privacy, MPP, and remote MCP documentation. Pryv's enclave deployment runs neither the MCP service
  nor the MPP gateway; those pages describe a separate deployment
- Responsive web UI plus an Expo launcher that opens the configured web deployment
- Playwright route and end-to-end test suites

## Requirements

- Node.js 24 LTS (24.5 or newer)
- pnpm 10 through Corepack (Node.js 25 and newer come without it: `npm install -g corepack`)
- A free [Thirdweb](https://thirdweb.com) project for wallet sign-in. Every page needs a sign-in
- For API keys, billing, usage and the playground: [pryv-tee](https://github.com/carrabre/pryv-tee)

Server proxies require TLS 1.3 with X25519MLKEM768 on HTTPS connections.
The example environment permits HTTP on loopback for local development. The deployment guide includes the
direct Node client, self-hosted dashboard TLS and staging verification steps.
[Hybrid TLS rollout](docs/DEPLOYMENT.md#hybrid-tls-rollout)

## Quick start

```bash
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
openssl rand -base64 32
```

In `.env.local`, paste the last line of output into `AUTH_SECRET` and your Thirdweb client ID into
`NEXT_PUBLIC_THIRDWEB_CLIENT_ID`. Never commit `.env.local` or real credentials. Then start the dashboard:

```bash
pnpm dev
```

It runs at [http://localhost:1147](http://localhost:1147). Every page redirects to `/login` until you sign
in with a wallet, the documentation included.

Dashboard pages also need a backend. `.env.example` expects it on `http://127.0.0.1:5001`. For local work, the
development server of `pryv-tee` needs no storage, Stripe or model account:

```bash
# in pryv-tee, after make setup
.venv/bin/python scripts/dev/sealed_local_server.py --stub-providers --port 5001
```

You can create and revoke keys there and see an empty balance. Everything is kept in memory. Buying credits
needs Stripe, so paid calls answer `402 insufficient_credits`.

## Configuration

[`.env.example`](.env.example) holds placeholders for every setting, and the
[configuration reference](docs/CONFIGURATION.md) explains them. The ones a local setup uses:

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Server-only signing key for authenticated cookies |
| `AUTH_ORIGIN` | Trusted platform origin used when verifying wallet sign-in |
| `AUTH_COOKIE_DOMAIN` | Optional trusted parent domain; blank keeps cookies host-only |
| `NEXT_PUBLIC_THIRDWEB_CLIENT_ID` | Browser-safe Thirdweb application ID |
| `THIRDWEB_SECRET_KEY` | Optional server-only key for the server's own calls to Thirdweb |
| `NEXT_PUBLIC_API_BASE_URL` | Public API origin shown in docs and used by browser API calls |
| `PRIVATE_API_BASE_URL` | Server-only target for API-key proxy routes |
| `PRIVATE_MPP_API_BASE_URL` | Server-only target for the MPP playground proxy |
| `PRIVATE_TEE_ENCLAVE_URL` | Server-only target for legacy subscription routes |
| `NEXT_PUBLIC_PLATFORM_URL` | Canonical platform origin |
| `NEXT_PUBLIC_MCP_URL` | Public URL of the separately deployed MCP server |

Variables beginning with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` are embedded in client bundles. Never put
private keys, provider secrets, database URLs, webhook secrets, or server API tokens in them.

World App sign-in and Vercel Analytics are optional and off by default. Thirdweb receives the wallet address
at every sign-in.

## Architecture

```text
Browser / Expo app
        |
        v
Next.js App Router
  |-- docs and model catalog (wallet sign-in needed)
  |-- wallet-authenticated dashboard
  |-- /api/v1/* same-origin proxy --------> configured API / TEE
  `-- /api/playground/mpp/* proxy --------> MPP gateway
```

Important directories:

- `app/(platform)` — dashboard and documentation routes
- `app/(auth)` — login and Thirdweb session routes
- `app/api` — server-side proxy and World App routes
- `components/platform` — reusable platform documentation UI
- `lib/platform` — proxy helpers and the API client
- `mobile` — Expo client workspace
- `tests` — Playwright route and end-to-end suites
- `docs` — public architecture, configuration, deployment, privacy, and troubleshooting references

## Development commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the web development server on port 1147 |
| `pnpm dev:clean` | Clear local build caches, free port 1147, and start the server |
| `pnpm build` | Create a production build |
| `pnpm lint` | Run Biome lint checks without changing files |
| `pnpm lint:fix` | Apply safe Biome lint fixes |
| `pnpm format` | Format tracked source files |
| `pnpm format:check` | Check formatting without changing files |
| `pnpm typecheck` | Run TypeScript without emitting files |
| `pnpm test` | Run fast unit tests |
| `pnpm test:e2e` | Run the Playwright suites |
| `pnpm test:tee` | Check against a [local pryv-tee checkout](docs/DEPLOYMENT.md#verify-a-local-pryv-tee-checkout) |
| `pnpm check` | Run lint, type checking, and unit tests |

The Playwright suites start the app with synthetic configuration. Backend-connected flows should
only be tested against an isolated non-production service.

## Mobile client

```bash
cp mobile/.env.example mobile/.env.local
pnpm --dir mobile start
```

All `EXPO_PUBLIC_*` values are readable from the built application. The launcher accepts only HTTPS
URLs outside local development and never receives cookies or tokens from the web application.

## MCP

The MCP service is separate from the bearer-key `/v1/*` API, and Pryv's enclave deployment does not run it.
If you operate one, use its URL:

```bash
codex mcp add pryv --url https://mcp.example.com/mcp
codex mcp login pryv
```

See the source under `app/(platform)/docs/mcp`.

## Safe deployment

Start from [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The checked-in defaults use localhost or
reserved example.com names and cannot connect to the former hosted environment. Configure trusted
origins and server-only upstreams explicitly, keep secrets outside the client bundle, and use an
isolated test backend before enabling authenticated or payment flows.

## Security and privacy limitations

This client does not make a deployment secure or compliant by itself. The separately operated
backend remains responsible for authorization, rate limiting, payment validation, PII processing,
retention, provider data handling, and audit controls. Review [SECURITY.md](SECURITY.md) and
[docs/PRIVACY.md](docs/PRIVACY.md) before deployment.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Please report security issues
privately as described in [SECURITY.md](SECURITY.md), not in a public issue. Community participation
is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License and attribution

Licensed under the [Apache License 2.0](LICENSE). This project is derived in part from Vercel's AI
Chatbot/Chat SDK template; attribution is preserved in [NOTICE](NOTICE). Review
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before distributing bundled builds.
