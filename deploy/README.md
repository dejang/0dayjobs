# Deployment

Production runs the frontend on **Cloudflare Workers with Static Assets** and the backend, database, migrations, and scout crawler on **Google Cloud (`us-central1`)**.

## Architecture

- **Cloudflare Worker (`apps/dashboard/worker/index.ts`, `apps/dashboard/wrangler.jsonc`)**
  - Serves static hashed bundles from `apps/dashboard/dist` directly at the edge (`html_handling: "none"`).
  - Routes `/`, `/log-in` to `/landing/index.html` and `/dashboard` to `/dashboard/index.html`.
  - Proxies `/auth*`, `/me`, `/jobs*`, `/searches*`, and `/health` to Cloud Run on the same origin so `SameSite=Lax` cookies and OAuth callbacks work without CORS.
  - Strips hop-by-hop and client-spoofed forwarding headers and injects `X-Origin-Secret` so direct requests to `*.run.app` are rejected (`403`) except `GET /health`.
- **Google Cloud (`us-central1`)**
  - **Artifact Registry (`0dayjobs/backend`)**: single container image built from `/Dockerfile` containing `dashboard`, `scout`, `migrate`, and `crates/storage/migrations`.
  - **Cloud SQL (`db-f1-micro`, PostgreSQL 18)**: connected from Cloud Run over an encrypted TLS tunnel via the built-in Cloud SQL Auth Proxy Unix socket.
  - **Cloud Run Job (`migrate`)**: runs `/usr/local/bin/migrate /app/migrations` (`DATABASE_MAX_CONNECTIONS=1`) during release before traffic shifts.
  - **Cloud Run Service (`dashboard`)**: runs `/usr/local/bin/dashboard` (`DATABASE_MAX_CONNECTIONS=5`, scales to zero when idle).
  - **Cloud Run Job (`scout`) + Cloud Scheduler**: runs `/usr/local/bin/scout` (`DATABASE_MAX_CONNECTIONS=2`, `SCOUT_RUN_INTERVAL_SECS=79200`) daily.

## One-time GCP Setup

Set shell variables first:

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="us-central1"
export GITHUB_REPO="owner/job-finder"
export GITHUB_OWNER_ID="your-numeric-github-owner-id"
export GITHUB_REPO_ID="your-numeric-github-repo-id"
export PUBLIC_ORIGIN="https://yourdomain.com"
export DB_PASSWORD="$(openssl rand -hex 24)"
export JWT_SECRET="$(openssl rand -hex 32)"
export ORIGIN_SECRET="$(openssl rand -hex 32)"

gcloud config set project "$PROJECT_ID"
```

### 1. Enable APIs and create Artifact Registry

```bash
gcloud services enable \
  run.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  cloudscheduler.googleapis.com \
  cloudbuild.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  cloudresourcemanager.googleapis.com

gcloud artifacts repositories create 0dayjobs \
  --repository-format=docker \
  --location="$REGION"

cat <<'EOF' > /tmp/ar-cleanup-policy.json
[
  {
    "name": "keep-recent-versions",
    "action": { "type": "Keep" },
    "mostRecentVersions": { "keepCount": 5 }
  }
]
EOF

gcloud artifacts repositories set-cleanup-policies 0dayjobs \
  --location="$REGION" \
  --policy=/tmp/ar-cleanup-policy.json
rm -f /tmp/ar-cleanup-policy.json
```

### 2. Create Cloud SQL (`db-f1-micro`)

```bash
gcloud sql instances create zerodayjobs-db \
  --database-version=POSTGRES_18 \
  --edition=ENTERPRISE \
  --tier=db-f1-micro \
  --region="$REGION" \
  --storage-type=SSD \
  --storage-size=10GB \
  --storage-auto-increase-limit=20 \
  --backup-start-time=03:00 \
  --deletion-protection

gcloud sql databases create zerodayjobs --instance=zerodayjobs-db
gcloud sql users create zerodayjobs --instance=zerodayjobs-db --password="$DB_PASSWORD"
```

Migration `0001` requires the `citext` extension. If your `zerodayjobs` user does not have permission to create extensions, connect once as `postgres` (for example via `gcloud sql connect zerodayjobs-db --user=postgres --database=zerodayjobs`) and run `CREATE EXTENSION IF NOT EXISTS citext;`.

### 3. Store runtime secrets in Secret Manager

```bash
export INSTANCE_CONN="${PROJECT_ID}:${REGION}:zerodayjobs-db"
export DATABASE_URL="postgres://zerodayjobs:${DB_PASSWORD}@/zerodayjobs?host=/cloudsql/${INSTANCE_CONN}&sslmode=disable"

printf '%s' "$DATABASE_URL"  | gcloud secrets create database-url  --data-file=-
printf '%s' "$JWT_SECRET"    | gcloud secrets create jwt-secret    --data-file=-
printf '%s' "$ORIGIN_SECRET" | gcloud secrets create origin-secret --data-file=-

# Replace with your OAuth app credentials:
printf '%s' "YOUR_GOOGLE_CLIENT_ID"       | gcloud secrets create google-client-id       --data-file=-
printf '%s' "YOUR_GOOGLE_CLIENT_SECRET"   | gcloud secrets create google-client-secret   --data-file=-
printf '%s' "YOUR_LINKEDIN_CLIENT_ID"     | gcloud secrets create linkedin-client-id     --data-file=-
printf '%s' "YOUR_LINKEDIN_CLIENT_SECRET" | gcloud secrets create linkedin-client-secret --data-file=-
```

### 4. Create least-privilege runtime service accounts

```bash
gcloud iam service-accounts create zerodayjobs-dashboard
gcloud iam service-accounts create zerodayjobs-scout

export DASHBOARD_SA="zerodayjobs-dashboard@${PROJECT_ID}.iam.gserviceaccount.com"
export SCOUT_SA="zerodayjobs-scout@${PROJECT_ID}.iam.gserviceaccount.com"

for sa in "$DASHBOARD_SA" "$SCOUT_SA"; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${sa}" \
    --role="roles/cloudsql.client"
done

for secret in database-url jwt-secret origin-secret google-client-id google-client-secret linkedin-client-id linkedin-client-secret; do
  gcloud secrets add-iam-policy-binding "$secret" \
    --member="serviceAccount:${DASHBOARD_SA}" \
    --role="roles/secretmanager.secretAccessor"
done

gcloud secrets add-iam-policy-binding database-url \
  --member="serviceAccount:${SCOUT_SA}" \
  --role="roles/secretmanager.secretAccessor"
```

### 5. Build initial image and create Cloud Run resources

Build natively for `linux/amd64` with Cloud Build (avoids slow cross-arch Docker emulation on Apple Silicon):

```bash
export INITIAL_IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/0dayjobs/backend:bootstrap"
gcloud builds submit --tag "$INITIAL_IMAGE" .

gcloud run jobs create migrate \
  --region="$REGION" \
  --image="$INITIAL_IMAGE" \
  --command="/usr/local/bin/migrate" \
  --args="/app/migrations" \
  --service-account="$SCOUT_SA" \
  --set-cloudsql-instances="$INSTANCE_CONN" \
  --set-env-vars="DATABASE_MAX_CONNECTIONS=1" \
  --set-secrets="DATABASE_URL=database-url:latest" \
  --max-retries=0 \
  --task-timeout=10m

gcloud run jobs execute migrate --region="$REGION" --wait

gcloud run deploy dashboard \
  --region="$REGION" \
  --image="$INITIAL_IMAGE" \
  --service-account="$DASHBOARD_SA" \
  --set-cloudsql-instances="$INSTANCE_CONN" \
  --set-env-vars="PUBLIC_ORIGIN=${PUBLIC_ORIGIN},DATABASE_MAX_CONNECTIONS=5" \
  --set-secrets="DATABASE_URL=database-url:latest,JWT_SECRET=jwt-secret:latest,ORIGIN_SECRET=origin-secret:latest,GOOGLE_CLIENT_ID=google-client-id:latest,GOOGLE_CLIENT_SECRET=google-client-secret:latest,LINKED_IN_APP_CLIENT_ID=linkedin-client-id:latest,LINKED_IN_APP_SECRET=linkedin-client-secret:latest" \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --cpu=1 \
  --memory=512Mi

gcloud run jobs create scout \
  --region="$REGION" \
  --image="$INITIAL_IMAGE" \
  --command="/usr/local/bin/scout" \
  --service-account="$SCOUT_SA" \
  --set-cloudsql-instances="$INSTANCE_CONN" \
  --set-env-vars="DATABASE_MAX_CONNECTIONS=2,SCOUT_RUN_INTERVAL_SECS=79200,SCOUT_FETCH_INTERVAL_SECS=2,SCOUT_INITIAL_CUTOFF_HOURS=24" \
  --set-secrets="DATABASE_URL=database-url:latest" \
  --max-retries=0 \
  --task-timeout=4h \
  --cpu=1 \
  --memory=512Mi
```

### 6. Schedule `scout` with Cloud Scheduler

```bash
gcloud iam service-accounts create zerodayjobs-scheduler
export SCHEDULER_SA="zerodayjobs-scheduler@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud run jobs add-iam-policy-binding scout \
  --region="$REGION" \
  --member="serviceAccount:${SCHEDULER_SA}" \
  --role="roles/run.invoker"

gcloud scheduler jobs create http scout-daily \
  --location="$REGION" \
  --schedule="0 4 * * *" \
  --time-zone="UTC" \
  --uri="https://run.googleapis.com/v2/projects/${PROJECT_ID}/locations/${REGION}/jobs/scout:run" \
  --http-method=POST \
  --oauth-service-account-email="$SCHEDULER_SA"
```

### 7. Configure Workload Identity Federation for GitHub Actions

```bash
gcloud iam service-accounts create github-deployer
export DEPLOYER_SA="github-deployer@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud artifacts repositories add-iam-policy-binding 0dayjobs \
  --location="$REGION" \
  --member="serviceAccount:${DEPLOYER_SA}" \
  --role="roles/artifactregistry.writer"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${DEPLOYER_SA}" \
  --role="roles/run.developer"

for sa in "$DASHBOARD_SA" "$SCOUT_SA"; do
  gcloud iam service-accounts add-iam-policy-binding "$sa" \
    --member="serviceAccount:${DEPLOYER_SA}" \
    --role="roles/iam.serviceAccountUser"
done

gcloud iam workload-identity-pools create github \
  --location="global"

gcloud iam workload-identity-pools providers create-oidc github-actions \
  --location="global" \
  --workload-identity-pool="github" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.repository_owner_id=assertion.repository_owner_id,attribute.environment=assertion.environment" \
  --attribute-condition="assertion.repository_owner_id=='${GITHUB_OWNER_ID}' && assertion.repository_id=='${GITHUB_REPO_ID}' && assertion.environment=='production'"

export PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER_SA" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principal://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/subject/repo:${GITHUB_REPO}:environment:production"

# Copy this value into the GCP_WORKLOAD_IDENTITY_PROVIDER GitHub secret:
echo "projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/providers/github-actions"
```

## One-time Cloudflare Setup

1. Create a scoped Cloudflare API token (**Edit Cloudflare Workers** template) and note your Account ID.
2. Build and deploy the Worker once so the script exists before uploading secrets:
   ```bash
   export API_ORIGIN="$(gcloud run services describe dashboard --region="$REGION" --format='value(status.url)')"
   pnpm --filter 'dashboard...' build
   pnpm --filter dashboard exec wrangler deploy --var "API_ORIGIN:${API_ORIGIN}"
   ```
3. Push the shared `ORIGIN_SECRET` directly from Secret Manager to the Worker:
   ```bash
   gcloud secrets versions access latest --secret=origin-secret \
     | pnpm --filter dashboard exec wrangler secret put ORIGIN_SECRET
   ```
4. Attach your domain in **Cloudflare Dashboard -> Workers & Pages -> `0dayjobs` -> Settings -> Domains & Routes -> Add -> Custom Domain** (for example `yourdomain.com`).
5. Register OAuth redirect URIs with Google and LinkedIn:
   - `https://yourdomain.com/auth/google/callback`
   - `https://yourdomain.com/auth/linkedin/callback`

## GitHub Actions Configuration (`production` environment)

Create a `production` environment in GitHub repository settings with deployment branch/tag protection limited to `v*` tags (and optional required reviewers).

### Environment Variables

| Variable | Value |
| --- | --- |
| `GCP_PROJECT_ID` | Your GCP project ID |
| `PUBLIC_ORIGIN` | Public origin URL (for example `https://yourdomain.com`) |

### Environment Secrets

| Secret | Value |
| --- | --- |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Full provider resource path from Step 7 |
| `GCP_SERVICE_ACCOUNT` | `github-deployer@<PROJECT_ID>.iam.gserviceaccount.com` |
| `CLOUDFLARE_API_TOKEN` | Scoped Workers Edit API token |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |

## Releasing

Tag a release (or trigger the `Release` workflow manually):

```bash
git tag v0.1.0
git push origin v0.1.0
```

`.github/workflows/release.yml` runs lint/tests, builds and pushes the container image, executes `migrate` (aborting on failure), deploys `dashboard` and `scout`, deploys the frontend Worker and static assets to Cloudflare wired to the deployed Cloud Run URL, and smoke-tests `/health`.

## Rollback

- **Cloud Run (`dashboard`)**: list revisions and shift 100% of traffic to the previous healthy revision:
  ```bash
  gcloud run revisions list --service=dashboard --region="$REGION"
  gcloud run services update-traffic dashboard --region="$REGION" --to-revisions="<PREVIOUS_REVISION>=100"
  ```
- **Cloudflare Worker (`0dayjobs`)**: revert to the previous Worker deployment:
  ```bash
  pnpm --filter dashboard exec wrangler rollback
  ```
