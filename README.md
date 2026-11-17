# Textotron

Textotron is a writing tool that signs text with [C2PA](https://c2pa.org) Content Credentials and a [CAWG](https://cawg.io) identity. Published texts carry an invisible watermark in every paragraph, so a copied excerpt leads back to its manifest and the full original. It is the text counterpart of [Mix-O-Tron](https://github.com/Cognitive-Proof/mixotron).

- **Write** Markdown with a live preview.
- **Profiles** hold who you sign as: display name, CAWG roles, and AI training and data mining preferences. Your CAWG identity is the GitHub account you sign in with.
- **Sign** a draft. The signed text gets a public page, `/d/<manifest id>`, rendered with [react-markdown-encoder](https://github.com/mrappard/react-markdown-encoder), which watermarks every element on the server.
- **Paste** from a signed page into the editor and Textotron recognises the quote: it removes the watermark, locks the pasted text as a quote and adds its source as an ingredient. Click a quote to change where it starts and ends, make it editable again, or delete it.
- **Verify** any pasted text at `/verify`: each watermarked source is checked, and each quote is compared with the signed original.

## Architecture

```
browser ── Next.js (this app) ──▶ c2pa-signing-service (Rust, private)  ──▶ soft-binding server
            better-auth, Prisma      POST /v1/sign, POST /v1/verify          manifests, originals,
            MongoDB / Firestore                                              watermark bindings
```

- **This app** handles the UI, accounts, profiles and documents. It does no C2PA work itself.
- **[c2pa-signing-service-rust](https://github.com/Cognitive-Proof/c2pa-signing-service-rust)** signs with c2pa-rs: the manifest, VSRMark soft binding, ingredients and CAWG identity. It also verifies pasted text. All validation runs there, with one set of c2pa-rs settings.
- **The soft-binding server** hosts manifests and the signed originals.

### What gets signed

| Assertion              | From                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `c2pa.actions.v2`      | `c2pa.created` with the chosen digital source type. A new version has `c2pa.opened` and `c2pa.edited` instead, and quoted ingredients get `c2pa.placed`.                 |
| `cawg.training-mining` | The profile's AI training and data mining preferences.                                                                                                                   |
| `cawg.identity`        | The GitHub account you signed in with, under your display name and roles, issued by the signing service as an ICA credential. Only added when you signed in with GitHub. |
| Ingredients            | Quotes added from pasted text (`componentOf`), and the earlier version (`parentOf`).                                                                                     |

The identity's provider is GitHub: signing in with GitHub proves you control the account, and Textotron confirms the account with GitHub again, using that sign-in's token, each time you sign. If the token has been revoked, the text is signed without an identity.

## Getting started

Requirements: Node 20+, Docker, and the signing service running locally (see below).

```bash
npm install
```

```bash
cp .env.example .env
```

Then fill in `BETTER_AUTH_SECRET`, for example from `openssl rand -base64 32`. Start MongoDB, a single-node replica set because Prisma needs one, and create the collections and indexes:

```bash
docker compose up -d
```

```bash
npx prisma db push
```

```bash
npm run dev
```

The app runs at http://localhost:3000.

### Running the signing service locally

Run [c2pa-signing-service-rust](https://github.com/Cognitive-Proof/c2pa-signing-service-rust) with `SOFT_BINDING_AUTH=none`, `STORE_ORIGINALS_ENABLED=true` and a `CAWG_ICA_ISSUER_KEY`, pointed at a soft-binding server. Then set `SIGNING_SERVICE_URL` to it, with `SIGNING_SERVICE_AUTH="none"`. The soft-binding server needs `parseManifestId`, the VSRMark extractor, an originals store, and public reads; see the signing service's `docs/soft-binding-server-integration.md`.

### Environment variables

| Variable                                    | Notes                                                                                                                                                                                    |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                        | Session secret. Required in production.                                                                                                                                                  |
| `BETTER_AUTH_URL`                           | Public URL of the app. Required in production.                                                                                                                                           |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub sign-in, from a GitHub OAuth App (see docs/deploy.md). Its callback URL is `<app URL>/api/auth/callback/github`. This is the sign-in method, and the source of the CAWG identity. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google sign-in. The redirect URI is `<app URL>/api/auth/callback/google`. Each provider is offered only when both its values are set; email and password always works.          |
| `PASSWORD_SIGN_IN`                          | `true` turns on email and password sign-in, for local development where the OAuth App's callback can't reach. Leave it unset in production.                                              |
| `DATABASE_URL`                              | MongoDB connection string.                                                                                                                                                               |
| `SIGNING_SERVICE_URL`                       | Base URL of the signing service.                                                                                                                                                         |
| `SIGNING_SERVICE_AUTH`                      | `google` (default) sends a Google ID token audienced to `SIGNING_SERVICE_URL`. `none` is for a local service.                                                                            |

## Scripts

| Command                         | Description                              |
| ------------------------------- | ---------------------------------------- |
| `npm run dev`                   | Development server (Turbopack).          |
| `npm run build`                 | Production build.                        |
| `npm run typecheck`             | `tsc --noEmit`.                          |
| `npm run check` / `check:write` | Biome lint and format.                   |
| `npm run db:push`               | Apply the Prisma schema to the database. |

## Deploying

Pushes to `main` deploy to Cloud Run in `cognitive-proof-prod` through `.github/workflows/release.yaml`, which typechecks, lints, builds the Dockerfile's standalone Next.js image, and deploys it with the service's configuration. The one-time setup (service accounts, secrets, Workload Identity Federation, repository variables and database indexes) is in [docs/deploy.md](docs/deploy.md).

- **Signing service access:** the runtime service account needs `roles/run.invoker` on the signing service, and `SIGNING_SERVICE_AUTH` stays at `google`.
- **Database:** Prisma works on Firestore's MongoDB-compatible API (tested 2026-11-15: sign-up, profiles, signing, public pages). Writes avoid multi-document transactions: better-auth runs with `transaction: false`, and nested data uses composite types. Creating indexes with `prisma db push` needs `roles/datastore.indexAdmin`; without the indexes, the app works, but the database doesn't enforce unique emails and session tokens.
- **The signing service's issuer DID** must be in a verifier's `cawg_trust.trusted_ica_issuers` for identities to show as trusted. The signing service trusts its own issuer, so `/verify` shows them as valid.

## Known gaps

- **Markdown only.** Plain text renders as Markdown.
- **GitHub is the only identity.** Other verified accounts, WebAuthn device keys and trust registry enrollment, as in Mix-O-Tron, are later work.
- **Short elements aren't watermarked.** Headings and list items under 47 characters carry no watermark, so they can't be traced on their own.
- **Not deployed yet.** The image builds and runs for `linux/amd64`, and the app works on Firestore, but nothing has run on Cloud Run until the setup in [docs/deploy.md](docs/deploy.md) is done.
