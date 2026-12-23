#!/usr/bin/env bash
# Deploys the app to Google Cloud Run, private to the Google accounts you name.
#
# Run it in Google Cloud Shell (https://shell.cloud.google.com), which is already signed in:
#   git clone https://github.com/kkaran350/fssai-compliance && cd fssai-compliance
#   bash scripts/deploy-cloud-run.sh PROJECT_ID [you@gmail.com,colleague@company.com]
#
# What it does (safe to run again; a second run deploys the new version):
#   1. turns on the Google Cloud services it needs;
#   2. stores the Gemini key in Secret Manager (asked for once, not shown, never in the code);
#   3. builds the image with Cloud Build (the build runs the test suite: a failing test stops the deploy);
#   4. deploys to Cloud Run in Mumbai (asia-south1), at most 3 instances, scaling to zero when unused;
#   5. puts Google sign-in (IAP) in front of it: only the accounts named can open it.
# Accounts can be added later with the last command it prints.
set -euo pipefail

PROJECT="${1:?Usage: bash scripts/deploy-cloud-run.sh PROJECT_ID [email,email,...]}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-fssai-compliance}"
SECRET=gemini-api-key

gcloud config set project "$PROJECT" >/dev/null
ME="$(gcloud config get-value account 2>/dev/null)"
USERS="${2:-$ME}"
NUM="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
RUNTIME_SA="${NUM}-compute@developer.gserviceaccount.com"

echo "== 1/5 Turning on services (first time: about a minute)"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iap.googleapis.com
# Newer projects build with the default compute account, which needs the builder role.
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$RUNTIME_SA" \
  --role=roles/run.builder --condition=None >/dev/null

echo "== 2/5 Gemini key in Secret Manager"
if gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  echo "Secret $SECRET exists; keeping it. (Replace the key: gcloud secrets versions add $SECRET --data-file=-)"
else
  read -rsp "Paste the Gemini API key (it is not shown) and press Enter: " KEY; echo
  [ -n "$KEY" ] || { echo "No key given."; exit 1; }
  printf '%s' "$KEY" | gcloud secrets create "$SECRET" --replication-policy=automatic --data-file=-
  unset KEY
fi
gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:$RUNTIME_SA" \
  --role=roles/secretmanager.secretAccessor >/dev/null

echo "== 3/5 and 4/5 Building (runs the tests) and deploying: about 5 minutes"
gcloud run deploy "$SERVICE" --source . --region "$REGION" --memory 512Mi --max-instances 3 \
  --set-secrets "GEMINI_API_KEY=$SECRET:latest" --no-allow-unauthenticated --quiet

echo "== 5/5 Google sign-in: allowing $USERS"
# Kept apart from the deploy: if sign-in cannot be set up (it can differ for projects without an organization),
# the app is still deployed, and stays closed to everyone until access is sorted out.
iap_ok=true
gcloud beta services identity create --service=iap.googleapis.com --project="$PROJECT" >/dev/null 2>&1 || true
gcloud run services update "$SERVICE" --region "$REGION" --iap --quiet || iap_ok=false
if $iap_ok; then
  gcloud run services add-iam-policy-binding "$SERVICE" --region "$REGION" \
    --member="serviceAccount:service-${NUM}@gcp-sa-iap.iam.gserviceaccount.com" --role=roles/run.invoker >/dev/null || iap_ok=false
fi
if $iap_ok; then
  for u in ${USERS//,/ }; do
    gcloud iap web add-iam-policy-binding --resource-type=cloud-run --service="$SERVICE" --region="$REGION" \
      --member="user:$u" --role=roles/iap.httpsResourceAccessor >/dev/null || iap_ok=false
    $iap_ok && echo "  allowed: $u"
  done
fi
if ! $iap_ok; then
  echo
  echo "!! The app is deployed but Google sign-in could not be set up, so it is closed to everyone for now."
  echo "!! Copy the error above to Claude. Meanwhile you can open it yourself through a local tunnel in Cloud Shell:"
  echo "!!   gcloud run services proxy $SERVICE --region $REGION --port 8080   (then Web Preview, port 8080)"
  exit 1
fi

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
echo
echo "Deployed: $URL"
echo "Open it in a browser signed in to one of the allowed Google accounts (the first sign-in can take a minute to start working)."
echo "Allow another account:"
echo "  gcloud iap web add-iam-policy-binding --resource-type=cloud-run --service=$SERVICE --region=$REGION --member=user:NAME@EXAMPLE.COM --role=roles/iap.httpsResourceAccessor"
