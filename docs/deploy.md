# Deploying to Cloud Run

Textotron runs on Cloud Run in `cognitive-proof-prod` (`northamerica-northeast2`), next to its Firestore database and the c2pa-signing-service. `.github/workflows/release.yaml` deploys every push to `main`: typecheck and lint, build the image, push it to Artifact Registry, and deploy with the configuration in the workflow.

This page is the one-time setup the workflow needs. Run the commands as a project owner, after `gcloud auth login`.

## What runs where

| Identity              | Used for                                             | Needs                                                                       |
| --------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| `textotron-deployer@` | GitHub Actions, through Workload Identity Federation | Push images; deploy and make the service public; act as the runtime account |
| `textotron-runtime@`  | The running app                                      | Read its secrets; invoke the signing service                                |

| Setting         | Value                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| App URL         | `https://textotron-171583391310.northamerica-northeast2.run.app`, or a custom domain                                     |
| Signing service | `https://c2pa-signing-service-171583391310.northamerica-northeast2.run.app`                                              |
| Secrets         | `textotron-better-auth-secret`, `textotron-database-url`, `textotron-github-client-id`, `textotron-github-client-secret` |

`171583391310` is the project number of `cognitive-proof-prod`. Cloud Run URLs are `https://<service>-<project number>.<region>.run.app`.

## 1. APIs and the image repository

```bash
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project cognitive-proof-prod
```

```bash
gcloud artifacts repositories create textotron --repository-format=docker --location=northamerica-northeast2 --project cognitive-proof-prod
```

## 2. Service accounts

```bash
gcloud iam service-accounts create textotron-runtime --display-name="Textotron (Cloud Run runtime)" --project cognitive-proof-prod
```

```bash
gcloud iam service-accounts create textotron-deployer --display-name="Textotron (GitHub Actions deployer)" --project cognitive-proof-prod
```

The deployer pushes images, deploys the service and makes it public (`run.admin`), and runs it as the runtime account. The organization only allows IAM members from its own domain, so `allUsers` can't be an invoker. Instead the workflow deploys with `--no-invoker-iam-check`, like the soft-binding server.

```bash
gcloud projects add-iam-policy-binding cognitive-proof-prod --member=serviceAccount:textotron-deployer@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/run.admin
```

```bash
gcloud artifacts repositories add-iam-policy-binding textotron --location=northamerica-northeast2 --member=serviceAccount:textotron-deployer@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/artifactregistry.writer --project cognitive-proof-prod
```

```bash
gcloud iam service-accounts add-iam-policy-binding textotron-runtime@cognitive-proof-prod.iam.gserviceaccount.com --member=serviceAccount:textotron-deployer@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/iam.serviceAccountUser --project cognitive-proof-prod
```

The runtime account calls the private signing service:

```bash
gcloud run services add-iam-policy-binding c2pa-signing-service --region=northamerica-northeast2 --member=serviceAccount:textotron-runtime@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/run.invoker --project cognitive-proof-prod
```

## 3. Secrets

Each command reads the value from standard input. Paste it, then press Ctrl-D.

Sign-in uses a GitHub App (GitHub → Settings → Developer settings → GitHub Apps → New GitHub App):

- **Homepage URL:** the app URL.
- **Redirect URIs:** `<app URL>/api/auth/callback/github`, plus `http://localhost:3000/api/auth/callback/github` for local development. No wildcard matching, token expiry, installation authorization or device flow.
- **Webhook:** inactive.
- **Permissions:** only Account permissions → Email addresses: Read-only. better-auth reads the user's verified email.
- **Where it can be installed:** any account, so anyone can sign in.

Copy its Client ID, and generate a client secret. Google sign-in can be added the same way later, with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and the redirect URI `<app URL>/api/auth/callback/google`.

```bash
openssl rand -base64 32 | tr -d '\n' | gcloud secrets create textotron-better-auth-secret --data-file=- --project cognitive-proof-prod
```

```bash
gcloud secrets create textotron-database-url --data-file=- --project cognitive-proof-prod
```

```bash
gcloud secrets create textotron-github-client-id --data-file=- --project cognitive-proof-prod
```

```bash
gcloud secrets create textotron-github-client-secret --data-file=- --project cognitive-proof-prod
```

Let the runtime account read them:

```bash
for s in textotron-better-auth-secret textotron-database-url textotron-github-client-id textotron-github-client-secret; do gcloud secrets add-iam-policy-binding $s --member=serviceAccount:textotron-runtime@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/secretmanager.secretAccessor --project cognitive-proof-prod; done
```

## 4. Workload Identity Federation

GitHub Actions signs in as the deployer account, but only for runs in `Cognitive-Proof/textotron`. The provider lives in the project's existing `github` pool, beside the other repositories' providers.

```bash
gcloud iam workload-identity-pools providers create-oidc textotron-repo --location=global --workload-identity-pool=github --display-name="Cognitive-Proof/textotron" --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository --attribute-condition="assertion.repository=='Cognitive-Proof/textotron'" --project cognitive-proof-prod
```

```bash
gcloud iam service-accounts add-iam-policy-binding textotron-deployer@cognitive-proof-prod.iam.gserviceaccount.com --role=roles/iam.workloadIdentityUser --member="principalSet://iam.googleapis.com/projects/171583391310/locations/global/workloadIdentityPools/github/attribute.repository/Cognitive-Proof/textotron" --project cognitive-proof-prod
```

## 5. Repository variables

These aren't secrets. The workflow reads them as `vars.*`.

```bash
gh variable set GCP_PROJECT_ID --repo Cognitive-Proof/textotron --body cognitive-proof-prod
```

```bash
gh variable set REGION --repo Cognitive-Proof/textotron --body northamerica-northeast2
```

```bash
gh variable set NAME --repo Cognitive-Proof/textotron --body textotron
```

```bash
gh variable set DOCKER_LOCATION --repo Cognitive-Proof/textotron --body northamerica-northeast2-docker.pkg.dev/cognitive-proof-prod/textotron
```

```bash
gh variable set WIF_PROVIDER --repo Cognitive-Proof/textotron --body projects/171583391310/locations/global/workloadIdentityPools/github/providers/textotron-repo
```

```bash
gh variable set WIF_SERVICE_ACCOUNT --repo Cognitive-Proof/textotron --body textotron-deployer@cognitive-proof-prod.iam.gserviceaccount.com
```

```bash
gh variable set RUNTIME_SERVICE_ACCOUNT --repo Cognitive-Proof/textotron --body textotron-runtime@cognitive-proof-prod.iam.gserviceaccount.com
```

```bash
gh variable set APP_URL --repo Cognitive-Proof/textotron --body https://textotron-171583391310.northamerica-northeast2.run.app
```

```bash
gh variable set SIGNING_SERVICE_URL --repo Cognitive-Proof/textotron --body https://c2pa-signing-service-171583391310.northamerica-northeast2.run.app
```

## 6. Database indexes

`prisma db push` creates the unique indexes on user email and session token, plus the lookup indexes. It needs an identity with `datastore.indexes.create` (`roles/datastore.indexAdmin`). Run it once from a checkout, with `DATABASE_URL` set to the production database, and again whenever `prisma/schema.prisma` changes:

```bash
npx prisma db push
```

## 7. The signing service

Textotron needs the signing service's ingredients, CAWG identity and `/v1/verify` (c2pa-signing-service-rust `main` from 2026-11-14 or later), deployed with `STORE_ORIGINALS_ENABLED=true` and a `CAWG_ICA_ISSUER_KEY`. See that repository's README.

As of 2026-11-16 it runs `9346e2f` (revision `c2pa-signing-service-00003`), with the issuer key in the secret `c2pa-cawg-ica-issuer-key`. `gcloud run deploy --source` doesn't work in this project, because Cloud Build's default service account can't read the uploaded source. So build the image locally and deploy it, from a checkout of c2pa-signing-service-rust:

```bash
docker build --platform linux/amd64 -t northamerica-northeast2-docker.pkg.dev/cognitive-proof-prod/cloud-run-source-deploy/c2pa-signing-service:$(git rev-parse --short HEAD) .
```

```bash
docker push northamerica-northeast2-docker.pkg.dev/cognitive-proof-prod/cloud-run-source-deploy/c2pa-signing-service:$(git rev-parse --short HEAD)
```

```bash
gcloud run deploy c2pa-signing-service --image northamerica-northeast2-docker.pkg.dev/cognitive-proof-prod/cloud-run-source-deploy/c2pa-signing-service:$(git rev-parse --short HEAD) --region northamerica-northeast2 --project cognitive-proof-prod
```

## Deploying

Until `WIF_PROVIDER` is set (step 5), the deploy job is skipped and only typecheck and lint run. After that, push to `main`, or run the workflow by hand:

```bash
gh workflow run release.yaml --repo Cognitive-Proof/textotron --ref main
```

If you move the app to a custom domain, update `APP_URL` and the Google OAuth redirect URI to match.
