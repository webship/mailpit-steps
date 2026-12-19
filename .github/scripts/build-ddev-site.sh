#!/usr/bin/env bash
# Builds the test site of the pack in a DDEV project: the pack's mail demo (site/server.js) served by the web
# container, its mail going to the project's own mail catcher (Mailpit, built into every DDEV project, at port 8026
# of the site), and the accounts file the demo mails password resets to. The test suite's default site.
#
# Settings (environment):
#   PROJECT_NAME   the DDEV project (mailpitsteps): the site is https://<PROJECT_NAME>.ddev.site
#   SITE_DIR       the project's folder (../mailpit-site beside this repository)
#   MEMORY_LIMIT   the web container's memory cap (512m)
#   ACCOUNTS_ONLY  1: build nothing; write the accounts file again
#   COUNTS_ONLY    1: build nothing; print the accounts the demo knows, one per line (a run leaves them as they were)
#   GITHUB_ENV     on GitHub Actions: LAUNCH_URL and MAIL_URL are written there for the next steps
#
# The accounts (handles of cucumber.js): administrator (administrator@example.com), editor (editor@example.com).
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROJECT_NAME="${PROJECT_NAME:-mailpitsteps}"
SITE_DIR="${SITE_DIR:-$REPO_DIR/../mailpit-site}"
MEMORY_LIMIT="${MEMORY_LIMIT:-512m}"
SITE_URL="https://${PROJECT_NAME}.ddev.site"
MAIL_URL="${SITE_URL}:8026"

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"

write_accounts() {
  mkdir -p "$SITE_DIR/site"
  cat > "$SITE_DIR/site/accounts.json" <<'JSONEOF'
{
  "administrator": { "email": "administrator@example.com", "name": "Administrator Test" },
  "editor": { "email": "editor@example.com", "name": "Editor Test" }
}
JSONEOF
}

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  write_accounts
  echo "Wrote the accounts of $SITE_URL."
  exit 0
fi

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  python3 -c "import json,sys; d=json.load(open(sys.argv[1])); [print(f'account {k} {v[\"email\"]}') for k,v in sorted(d.items())]" "$SITE_DIR/site/accounts.json"
  exit 0
fi

cd "$SITE_DIR"
if command -v ddev >/dev/null; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j </dev/null 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

# A generic project with no database: the web container runs no web server of its own; the router sends ports 80
# and 443 of the project's address to the demo on port 8080, and 8025/8026 to the project's mail catcher.
ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name="$PROJECT_NAME" \
  --nodejs-version=24 --omit-containers=db </dev/null

# The demo: the pack's own code, copied into the project.
mkdir -p "$SITE_DIR/site/files"
cp "$REPO_DIR/site/server.js" "$SITE_DIR/site/server.js"
cp "$REPO_DIR/site/files/"* "$SITE_DIR/site/files/"
write_accounts

cat > .ddev/config.mailpit.yaml <<YAMLEOF
# The pack's mail demo in this project: the web container runs it as a daemon on port 8080 and sends its mail over
# SMTP to the project's own mail catcher (127.0.0.1:1025 in the web container; its inbox at ${MAIL_URL}).
web_extra_exposed_ports:
  - name: mail-demo
    container_port: 8080
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: mail-demo
    command: "node /var/www/html/site/server.js"
    directory: /var/www/html
web_environment:
  - PORT=8080
  - APP_URL=${SITE_URL}
  - SMTP_HOST=127.0.0.1
  - SMTP_PORT=1025
  - ACCOUNTS_FILE=/var/www/html/site/accounts.json
YAMLEOF

# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<YAMLEOF
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
YAMLEOF

ddev start -y </dev/null

# Wait for the demo and the mail catcher to answer.
for i in $(seq 1 60); do
  if curl -fsk "$SITE_URL/health" >/dev/null 2>&1 && curl -fsk "$MAIL_URL/api/v1/info" >/dev/null 2>&1; then
    break
  fi
  [ "$i" = 60 ] && { echo "The demo or the mail catcher did not answer at $SITE_URL / $MAIL_URL." >&2; ddev logs -s web </dev/null | tail -40 >&2; exit 1; }
  sleep 2
done

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
  echo "MAIL_URL=$MAIL_URL" >> "$GITHUB_ENV"
fi
VERSION="$(curl -fsk "$MAIL_URL/api/v1/info" | python3 -c "import json,sys; print(json.load(sys.stdin)['Version'])" 2>/dev/null || echo unknown)"
echo "Built the mail demo at $SITE_URL, its mail catcher ${VERSION} at $MAIL_URL"
