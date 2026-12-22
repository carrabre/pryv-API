# Changelog

## Unreleased

- Prepared a sanitized initial public snapshot.
- Replaced hosted-service defaults with localhost and reserved example values.
- Converted runtime configuration to placeholder-only environment templates.
- Removed private integrations, internal operational documentation, historical user-derived test
  assets, and assets without confirmed redistribution provenance.
- Added public architecture, deployment, privacy, security, contribution, and support guidance.
- Redirects use `AUTH_ORIGIN` behind a reverse proxy, and `/login?redirect=` cannot leave the site.
- A key revocation that the service did not confirm is shown as an error.
- Sign-in routes refuse bodies above 64 KiB, and the supplied Caddyfile above 12 MB.
- The playground shows the preview fee, error codes, image limits, and all default redaction types.
- API documentation, samples, and `llms*.txt` match the backend, including what redaction misses.
- Models: Claude Opus 5.6 and Sonnet 5.6, Gemini Helium and Gemini 3.5 Flash-Lite are new. The efforts
  and the default effort of every model are those of its provider. `none` is no longer listed: it sends no
  setting, and most models then think at `medium` or `high`. Older ids no longer lead to dearer models.
- The local backend is expected on port 5001, as in `pryv-tee`: AirPlay uses 5000 on a Mac. The configuration
  reference covers every setting and says what happens without it.
- `scripts/tlscheck` passes the supplied Caddy profile and refuses endpoints that allow any classical
  key exchange.

No public release has been created from this snapshot.
