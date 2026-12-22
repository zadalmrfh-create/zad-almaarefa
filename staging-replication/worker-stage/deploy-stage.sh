#!/usr/bin/env bash
# This script deploys only a unique, expiring synthetic-data Worker.
# Run in the owner's authenticated Cloud Shell, with a pinned Git SHA.
set -euo pipefail
umask 077
export WRANGLER_SEND_METRICS=false
REV="${1:-}"
[[ "$REV" =~ ^[a-f0-9]{40}$ ]] || { echo 'PINNED_COMMIT_REQUIRED'; exit 1; }
DIR=$(mktemp -d)
NAME="zad-replica-stage-$(date +%s)-$RANDOM"
DEPLOY_ATTEMPTED=0
cleanup(){
  cd "$DIR"
  rm -f secrets.json
  if [[ "$DEPLOY_ATTEMPTED" == 1 ]]; then
    echo "=== REMOVE ONLY THE TEMPORARY WORKER: $NAME ==="
    if ! npx --yes wrangler@4.177.0 delete --name "$NAME"; then
      echo "CLEANUP_FAILED: remove only $NAME in Cloudflare dashboard"
    fi
  fi
  cd "$HOME"
  rm -rf "$DIR"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cd "$DIR"
BASE="https://raw.githubusercontent.com/zadalmrfh-create/zad-almaarefa/$REV/staging-replication/worker-stage"
for F in index.mjs source.mjs runtime.mjs SHA256SUMS; do
  curl --fail --silent --show-error --location --max-time 45 "$BASE/$F" -o "$F"
done
sha256sum -c SHA256SUMS
ACTIVE=$(gcloud config get-value account 2>/dev/null)
[[ "$ACTIVE" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]] || { echo 'GOOGLE_ACCOUNT_NOT_READY'; exit 1; }
declare -A ACCESS
for P in zad-meet-1 zad-meet-2 zad-chat-1 zad-chat-2; do
  SA="${P%-*}-staging@$P.iam.gserviceaccount.com"
  echo "=== $P ==="
  # Prior, approved 30-minute role binding only on this staging service account.
  # Refresh only if needed, no owner/admin roles and no service account keys.
  if ! TOKEN=$(gcloud auth print-access-token --project="$P" --impersonate-service-account="$SA" 2>/dev/null); then
    gcloud iam service-accounts add-iam-policy-binding "$SA" --project="$P" \
      --member="user:$ACTIVE" --role="roles/iam.serviceAccountTokenCreator" \
      --condition="expression=request.time < timestamp(\"$(date -u -d '+30 minutes' +%Y-%m-%dT%H:%M:%SZ)\"),title=zad-staging-test" >/dev/null
    TOKEN=""
    for I in $(seq 1 16); do
      if TOKEN=$(gcloud auth print-access-token --project="$P" --impersonate-service-account="$SA" 2>auth.log); then break; fi
      echo "Waiting for $P IAM propagation ($I/16)"
      sleep 20
    done
    [[ -n "$TOKEN" ]] || { cat auth.log; exit 1; }
  fi
  # Environment is private to this Cloud Shell process; never print credentials.
  VAR=$(echo "${P#zad-}" | tr -d '-' | tr '[:lower:]' '[:upper:]')
  ACCESS[$VAR]="$TOKEN"
  unset TOKEN
  echo "$P READY"
done
export KEY=$(openssl rand -hex 32)
export RUN="test-stage-$(date +%s)-$RANDOM"
export EXPIRES=$(( $(date +%s)*1000 + 600000 ))
for V in MEET1 MEET2 CHAT1 CHAT2; do export "$V=${ACCESS[$V]}"; done
python3 -c 'import os,json; print(json.dumps({k:os.environ[k] for k in ["KEY","RUN","EXPIRES","MEET1","MEET2","CHAT1","CHAT2"]}))' > secrets.json
unset ACCESS MEET1 MEET2 CHAT1 CHAT2
cat > wrangler.toml <<TOML
name = "$NAME"
main = "index.mjs"
compatibility_date = "2026-01-01"
workers_dev = true
preview_urls = false
[vars]
STAGE_ONLY = "yes"
[[durable_objects.bindings]]
name = "STAGE"
class_name = "ZadStage"
[[migrations]]
tag = "v1"
new_sqlite_classes = ["ZadStage"]
TOML
DEPLOY_ATTEMPTED=1
npx --yes wrangler@4.177.0 deploy --secrets-file secrets.json | tee deploy.log
rm -f secrets.json
URL=$(grep -oE "https://$NAME\.[a-zA-Z0-9.-]+\.workers\.dev" deploy.log | head -1)
[[ -n "$URL" ]] || { echo 'DEPLOY_URL_NOT_FOUND'; exit 1; }
# The global workers.dev route can briefly return 1042 after deployment.
# Wait for the real health body, then confirm the same application handles
# an authenticated DO probe and a denied unauthenticated request.
READY=0
for I in $(seq 1 30); do
  if [[ "$(curl -sS --max-time 10 "$URL/health" || true)" == ZAD_STAGE_READY ]]; then READY=1; break; fi
  sleep 5
done
[[ "$READY" == 1 ]] || { echo 'ROUTE_NOT_READY'; exit 1; }
echo 'Worker route ready; waiting 30 seconds for edge propagation...'
sleep 30
request_retry(){
  local path="$1" auth="$2" attempts=15 network_retries=0
  local -a headers=()
  [[ "$auth" == yes ]] && headers=(-H "Authorization: Bearer $KEY")
  for I in $(seq 1 "$attempts"); do
    : > result.json
    HTTP=$(curl -sS --max-time 60 -X POST "${headers[@]}" -o result.json -w '%{http_code}' "$URL/$path") || HTTP=000
    if [[ "$HTTP" == 000 ]] || { [[ "$HTTP" == 404 ]] && grep -qi '1042' result.json; } || { [[ "$HTTP" == 409 ]] && grep -q '"error":"BUSY"' result.json; }; then
      echo "Retry $path: HTTP $HTTP (routing/transient $I/$attempts)"
      [[ "$I" == "$attempts" ]] || sleep 8
      continue
    fi
    if [[ "$HTTP" == 502 ]] && grep -q '"error":"MIRROR_UNAVAILABLE"' result.json && grep -Eq '"kind":"(NETWORK_ERROR|TIMEOUT)"' result.json && [[ "$network_retries" -lt 3 ]]; then
      network_retries=$((network_retries+1))
      echo "Retry $path: temporary Firebase transport failure ($network_retries/3)"
      sleep 5
      continue
    fi
    return 0
  done
  echo "RETRY_EXHAUSTED: $path (HTTP $HTTP)"
  return 1
}
request_retry initial no
[[ "$HTTP" == 403 ]] && python3 -c 'import json; assert json.load(open("result.json"))=={"ok":False,"error":"DENIED"}' || { echo 'AUTH_CHECK_FAILED'; exit 1; }
echo "UNAUTHORIZED HTTP: $HTTP (PASS)"
for STEP in probe initial failover during-outage deletion recovery; do
  echo "=== $STEP ==="
  request_retry "$STEP" yes
  cat result.json; printf '\nHTTP: %s\n' "$HTTP"
  if [[ "$HTTP" != 200 ]]; then echo "STAGE_STEP_FAILED: $STEP"; exit 1; fi
  python3 -c 'import json,sys; d=json.load(open("result.json")); sys.exit(0 if d.get("ok") is True and d.get("step")==sys.argv[1] else 1)' "$STEP"
done
echo 'ZAD_STAGE_FULL_PASS'
unset KEY
