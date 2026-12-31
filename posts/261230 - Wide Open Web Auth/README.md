<!-- date: 2026-12-30T19:33:00-08:00 -->

# Wide Open Web Auth (WOWA)

One of the trickier problems in rebuilding an open, static-first web is authentication.  If you want readers to comment or participate on an independent site without forcing them to set up their own git repo first, you need some way to know who they are.  Reach for a centralized auth SaaS like Okta or Auth0 and you've handed your user directory to a middleman.  Hardcode a single Big Tech login and you're right back inside a walled garden.

So we built **WOWA (Wide Open Web Auth)** — a stateless, zero-database, zero-dependency OAuth attestation broker:

[https://github.com/wideopenweb/authentication](https://github.com/wideopenweb/authentication)

## Proofs, Not Directories

The core idea is simple: treat existing OAuth providers (**GitHub, Google, Microsoft, X, and Facebook**) purely as **verifiable identity proofs**, not as your identity itself.

When someone signs in through WOWA:

1. WOWA runs the OAuth 2.0 / OIDC handshake with whichever provider they choose (via a hosted `/login` chooser or direct `/auth/:provider` link).
2. It normalizes the result into a consistent portable identity proof (`provider`, `handle`, `name`, `email`, `avatar`, `profile_url`).
3. It mints a short-lived **ES256-signed attestation JWT** (`typ: "wowa+jwt"`) and immediately forgets the user.

There is no user table, no session store, and no central directory.  Any WOW site, comment relay, or client can verify attestations completely offline against `/.well-known/jwks.json`.

## Built to Be Tiny and Portable

- **Zero runtime dependencies** — written purely on Web Standards (`fetch`, `Request`, `Response`, `crypto.subtle`).
- **Runs anywhere** — the exact same code runs on **Node.js (>=20)** or on **Cloudflare Workers** (`src/worker.mjs`).
- **Five built-in providers** — `github`, `google`, `microsoft`, `x`, and `facebook`.  Enable whichever subset you want just by setting their client ID and secret.
- **Hardened by default** — PKCE (`S256`), signed short-lived `state` JWT, `HttpOnly` CSRF nonce cookie, fragment-based token return (`#wowa_token=...`), and a strict `WOWA_ALLOWED_ORIGINS` allowlist.

## How It Fits Into WOW

WOWA is the bridge between today's walled-garden accounts and sovereign web identities.  Someone can sign in with GitHub, Google, or X today to leave a reply on a static WOW site, and later — when they spin up their own domain and `identity/README.md` — claim those replies onto their own repo without ever being locked into a single provider.

Code, tests, and local/Cloudflare setup instructions are all up at [github.com/wideopenweb/authentication](https://github.com/wideopenweb/authentication).
