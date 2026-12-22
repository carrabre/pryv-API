# Open-source release checklist

This repository is public. A scan of its whole history on 22 December 2026 found no credential. The open
items below were meant to be closed before publication and still have to be.

## Security actions

- [ ] Revoke the two old provider keys.
- [ ] Inspect and remove sensitive content from Actions logs and artifacts, deployment logs,
  releases and draft releases, package/container registries, webhooks, Pages, and repository
  metadata.

## Legal and content review

- [x] Preserve the repository's existing Apache-2.0 license choice and upstream Vercel notice.
- [x] Remove the bundled font and first-party logo copies whose redistribution provenance was not
  established during the audit.
- [x] Replace the browser icon with a new source SVG and retain an Expo starter-asset notice for the
  generic mobile icons.
- [ ] Confirm the organization is authorized to publish and use the project name and associated
  trademarks.
- [ ] Obtain a legal/product decision for the restricted or missing-license MetaMask packages in
  the current Thirdweb dependency path, or remove/replace that path before public distribution.
- [ ] Review source and notice obligations for transitive native and image-processing binaries in
  every packaged mobile, container, or desktop distribution.

## Dependency review

The production license inventory currently includes MetaMask SDK packages whose published
license metadata is restricted or absent. They are transitive dependencies of the required
Thirdweb wallet client. This repository must not be described as an entirely permissive dependency
stack until that issue is resolved.

CI fails on every high or critical advisory in the production packages, except those that
`scripts/check-advisories.mjs` accepts with a reason and an end date. On 22 December 2026 the website had
two of them left, in zod 3 and in a package that nothing loads; the others are in the Expo tools of
`mobile/`. Look at each reason again before a release.

Run immediately before release:

```bash
node scripts/check-advisories.mjs
pnpm audit --prod
pnpm licenses list --prod --json
```

Review all high-severity advisories, deprecated packages, peer-resolution warnings, and packages
without machine-readable license metadata. Avoid untested cross-major overrides.

## Repository settings

- [ ] Confirm that someone reads the address in [SECURITY.md](SECURITY.md).
- [ ] Enable private vulnerability reporting, Dependabot alerts, and secret scanning.
- [ ] Protect `main`; require pull requests and the `CI` and `Gitleaks` checks.
- [ ] Disable force-pushes and branch deletion.
- [ ] Review the repository description, topics, homepage, social preview, Actions permissions,
  webhook destinations, deploy keys, applications, and environment/repository secrets.
- [ ] Enable Discussions only if maintainers intend to support them.

## Release verification

- [ ] Confirm that filesystem, full-history, build-output, and fresh-clone scans pass with both
  Gitleaks and TruffleHog.
- [ ] Run `pnpm install --frozen-lockfile`, `pnpm format:check`, `pnpm check`, `pnpm build`, the
  Playwright tests, and mobile type/lint checks from a fresh clone.
- [ ] Verify `.env.example` and `mobile/.env.example` contain placeholders only.
- [ ] Replace the `example.com` hosts in `public/llms.txt`, `public/llms-full.txt`, `public/robots.txt` and
  `public/sitemap.xml` before deploying.
- [ ] Deploy the backend that these pages describe first, then the dashboard.
