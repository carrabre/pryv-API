# Privacy considerations

This repository contains no production datasets or customer fixtures. Tests must use synthetic
identities, reserved domains, and non-routable example addresses.

The client can handle wallet addresses, API keys, billing status, usage records, prompts, uploaded
content, and PII-preview requests when connected to a backend. Those data categories can be
personal or sensitive even when they are pseudonymous.

## Who receives what

| Recipient | Data |
| --- | --- |
| Thirdweb | The wallet address at every sign-in. With an email or social wallet, also what the user enters there |
| The configured API, and for MPP the payment gateway | API keys, and prompts and files in the original: redaction happens there. Usage and billing records |
| The provider of the chosen model | The prompt after redaction, from the API |
| Stripe | Payment details, on its own checkout page |
| Vercel | Page views, only with `NEXT_PUBLIC_ENABLE_ANALYTICS=1` |
| World App | Only if World App sign-in is configured |

## What the operator decides

Deployers are responsible for defining and documenting:

- the purpose and legal basis for each data flow;
- processors involved in authentication, payment, model inference, telemetry, and hosting;
- collection, retention, deletion, access, and incident-response procedures;
- regional transfer and user-notice requirements;
- access controls for logs, traces, support records, and backups.

Do not put tokens, wallet activity, prompts, uploaded documents, request bodies, or user identifiers
in client or server logs. Analytics is disabled by default because enabling it can create new data
flows. Redaction does not find every identifier: the privacy page of the API documentation
(`app/(platform)/docs/reference/api/privacy/page.tsx`) gives the measured figures and the known gaps.

The Expo launcher opens the configured site in the system browser. It intentionally does not bridge
cookies, OAuth results, document contents, or access tokens to native code.
