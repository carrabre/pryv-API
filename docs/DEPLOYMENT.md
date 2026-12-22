# Deployment

## Safe baseline

1. Build from a clean checkout with Node.js 24 LTS (24.5 or newer) and the pinned pnpm version.
2. Set a new `AUTH_SECRET` and keep it in the hosting platform's secret store.
3. Set `AUTH_ORIGIN` and `NEXT_PUBLIC_PLATFORM_URL` to the exact HTTPS deployment origin.
4. Deploy the matching [pryv-tee](https://github.com/carrabre/pryv-tee) release first, because the pages and
   samples describe it. Configure the server-only upstreams for it. Its enclave release runs neither the MPP
   gateway nor the MCP service, so those pages need a separate deployment or should not be published.
5. Leave `AUTH_COOKIE_DOMAIN` blank unless cross-subdomain cookies are required.
6. Keep analytics and World App integrations disabled until separately reviewed.
7. Replace the `example.com` hosts in `public/llms.txt`, `public/llms-full.txt`, `public/robots.txt` and
   `public/sitemap.xml`.
8. Run the checks below before promotion.

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm check
pnpm build
```

## Production controls

Terminate TLS at a trusted proxy, set restrictive network rules on private upstreams, and prevent
the browser from reaching administrative services directly. Configure rate limiting, request-size
limits, authorization, payment verification, replay protection, logging redaction, retention, and
incident response in the backend and hosting layer.

Do not expose database credentials, provider keys, webhook secrets, or internal URLs through a
`NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` variable. Do not reuse development credentials.

## Containers and packaged builds

This repository does not ship a container image. If one is created, use a minimal runtime stage,
do not copy `.env.local`, source-control metadata, test artifacts, caches, or package-manager
credentials into it, and perform a separate dependency-license and vulnerability review.

## Rollback

Keep deployment versions in the hosting system rather than committed backup archives. A rollback
must not restore a known-vulnerable session secret or a repository revision containing removed
credentials.

## Hybrid TLS rollout

| Connection | Policy and verifiable boundary |
| --- | --- |
| Browser or Expo launcher → dashboard | On a self-hosted origin, the supplied Caddy configuration requires hybrid TLS 1.3 by default. On a hosted CDN, configure and measure the public terminator there. |
| Browser → bearer API or MCP service | The browser and the configured service negotiate independently. Browser JavaScript cannot authenticate the selected group. Configure and test each service origin separately. |
| Dashboard → key management, MPP and legacy subscription upstreams | All HTTPS proxies require TLS 1.3 with X25519MLKEM768 and reject classical-only peers before HTTP. |
| Node → bearer or MPP API directly | The repository's Node client requires the hybrid group by default. It verifies the certificate and hostname on the connection that carries the request. |

For self-hosting, bind Next on loopback with `APP_HOST=127.0.0.1 PORT=1147 pnpm start`. Set
`AUTH_ORIGIN` to the public HTTPS origin: redirects and sign-in use it, because Next sees only its own
loopback address behind the proxy.
On a maintained Caddy build with hybrid group support, set `DASHBOARD_HOST` in Caddy's
environment. The default `hybrid_only` profile rejects classical clients.
Reserve `PRYV_EDGE_PROFILE=hybrid_preferred` for a separate compatibility origin.
Run `caddy validate --config deployment/Caddyfile --adapter caddyfile`,
then use that file for the HTTPS listener. TLS terminates at Caddy. Configure a managed
load balancer or CDN independently if one sits in front of it. Caddy refuses request bodies above
12 MB, and the sign-in routes refuse more than 64 KiB.

Before promoting a named staging origin, run these fresh, credential-free handshakes with
OpenSSL 3.5+ and an independently trusted CA bundle. Record the origin, build, time,
certificate verification, TLS version and negotiated group from each successful connection.

```sh
check() {
  echo "== $*"
  openssl s_client -connect "${STAGING_HOST}:443" -servername "$STAGING_HOST" \
    -verify_hostname "$STAGING_HOST" -CAfile "$TRUSTED_CA_BUNDLE" -verify_return_error \
    -brief "$@" </dev/null
}
check -tls1_3
check -tls1_3 -groups X25519MLKEM768
check -tls1_3 -groups X25519:X448:P-256:P-384:P-521
check -tls1_2
```

On a `hybrid_only` origin the first two must connect with X25519MLKEM768, and the last two must end with
a TLS alert. `go run scripts/tlscheck/main.go "https://$STAGING_HOST" require` (Go 1.25+) makes the same
four checks. With `prefer` it checks a compatibility origin.

Check every HTTPS upstream for hybrid support before rollout. A classical-only service will
be unreachable. The policy above ends at the API. What the API opens itself are further hops: a
[strict enclave](https://github.com/carrabre/pryv-tee/blob/main/docs/NITRO_DEPLOYMENT.md#outgoing-connections)
demands the hybrid group from the model providers and Stripe (all accepted it on 22 December 2026), but
not yet from the interface of its storage provider, which carries ids and the storage token, never prompts
or files. `PRYV_TLS_MODE=prefer` permits unpinned HTTP loopback in development only.
When an upstream is a Nitro enclave, set its `PRIVATE_*_TLS_SPKI_PIN` (`docs/CONFIGURATION.md`): the
pin is what keeps the enclave's parent server from answering with a certificate of its own.
An upstream TLS failure produces a 502 and the
proxy does not resubmit a paid POST. Reconcile uncertain charges at the payment service.

Run `pnpm test:unit` to exercise hybrid, classical, TLS 1.2, certificate failures and proxy
behavior against disposable HTTPS peers. `pnpm exec playwright install --with-deps chromium
firefox webkit` followed by `pnpm test:transport` exercises bearer preview and MPP using isolated
upstreams. The browser lane uses HTTP on loopback for the fixture dashboard and bearer API.
The Next-to-MPP hop uses an authenticated, hybrid-only TLS listener.

### Playground privacy

No attestation verifier is available in the dashboard. To require verified inference, set
`PRYV_REQUIRE_VERIFIED_INFERENCE=true` on the server or build with
`NEXT_PUBLIC_REQUIRE_VERIFIED_INFERENCE=true`. The playground then omits the request form
and the MPP proxy rejects chat and PII preview before forwarding. Enforce the same requirement
on the separately hosted API and payment gateway. A cached client can still reach those origins.

The MPP playground accepts uncompressed JSON objects up to 10 MiB for chat and preview.
It rejects verification requests and explicit privacy modes other than `confidential_compute`.
An omitted mode retains compatibility. The gateway and dashboard can read the original input.
Selecting specific PII types replaces the backend defaults. Every message needs a preview, which costs
$0.05 on top of the chat. Use synthetic examples only.

### Direct Node client

From this checkout, run TypeScript clients using `pnpm exec tsx`. The same helper accepts
bearer and MPP paths, including streaming responses and payment challenges. Only pass
credentials to a configured, trusted origin.

```ts
import {requestUpstream} from './lib/platform/upstream-transport'

const url = new URL('/v1/pii/preview', process.env.PRYV_API_ORIGIN)
const response = await requestUpstream(url, {
  method: 'POST',
  headers: {
    authorization: `Bearer ${process.env.PRYV_API_KEY}`,
    'content-type': 'application/json',
  },
  body: JSON.stringify({
    model: 'gpt-6.2-sol',
    messages: [{role: 'user', content: 'Synthetic test message'}],
  }),
})
const result = await response.body.text()
```

Both policies authenticate the TLS terminator with ordinary certificates. The MPP gateway
and dashboard proxy can read the content they process. Enclave-verified inference requires
a shared challenge/evidence format, approved measurements and a client that binds the
attested key to its own TLS session. Those capabilities are unavailable in the current
playground. Wallet and release signatures, Nitro attestation, provider egress, device
outbox storage and archive recovery have separate owners and release gates.

### Verify a local pryv-tee checkout

With both repositories next to each other, run `pnpm test:tee` from this repository on macOS
or Linux. It uses the TEE checkout's TLS hook, OpenSSL profiles and model catalog. The full
test also loads its Flask application and checks a synthetic credit pack, the documented redaction
types and limits, and an unauthorized key-list request through the dashboard proxy. It uses disposable certificates and connected
local sockets. It requires the TEE's Python dependencies, Python linked to OpenSSL 3.5+, the
OpenSSL CLI and this repository's Node dependencies.

The runner selects `../pryv-tee/.venv/bin/python` when present. Override the checkout with
`PRYV_TEE_ROOT` or the interpreter with an absolute `PRYV_TEE_PYTHON` path.
`PRYV_TEST_TLS_ONLY=1 pnpm test:tee` explicitly selects the transport and model-catalog checks.
That mode uses a test HTTP responder with the release TLS configuration. Neither mode starts
the payment gateway or contacts a provider.
