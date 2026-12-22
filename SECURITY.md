# Security policy

## Supported versions

Security fixes are applied to the current `main` branch. Older commits and unmaintained forks are
not supported.

## Reporting a vulnerability

Do not open a public issue, discussion or pull request for a suspected vulnerability. Use GitHub's private
form: open this repository's **Security** tab and choose **Report a vulnerability** ([direct
link](https://github.com/carrabre/pryv-API/security/advisories/new)). Only the maintainers can read what you
send.

Include the affected route or component, reproduction steps, impact, and any suggested mitigation.
Remove secrets and personal data from the report. Maintainers will coordinate disclosure after a
fix is available.

## Credential exposure

Treat any credential committed to Git—even briefly—as compromised. Revoke or rotate it first, then
remove it from the full Git history. Deleting it only from the latest commit is not sufficient.

Values prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` are public by design and must never contain
credentials, private keys, signing secrets, database URLs, or privileged provider tokens.
