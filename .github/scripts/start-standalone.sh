#!/usr/bin/env bash
# The standalone way, without DDEV: the mail catcher (Mailpit) in a container of its own, and the pack's mail demo
# (site/server.js) on the host with Node.js. Both listen on 127.0.0.1 only.
#
#   .github/scripts/start-standalone.sh          start (or start again)
#   .github/scripts/start-standalone.sh stop     stop both and remove the container
#
# Settings (environment):
#   MAILPIT_IMAGE  the image (axllent/mailpit:latest)
#   CONTAINER      the container's name (mailpit-steps-catcher)
#   APP_PORT       the demo's port (18080);  MAIL_PORT the inbox and API (18025);  SMTP_PORT the SMTP port (11025)
#   GITHUB_ENV     on GitHub Actions: LAUNCH_URL and MAIL_URL are written there for the next steps
#
# Then: LAUNCH_URL=http://127.0.0.1:18080 MAIL_URL=http://127.0.0.1:18025 npx cucumber-js
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MAILPIT_IMAGE="${MAILPIT_IMAGE:-axllent/mailpit:latest}"
CONTAINER="${CONTAINER:-mailpit-steps-catcher}"
APP_PORT="${APP_PORT:-18080}"
MAIL_PORT="${MAIL_PORT:-18025}"
SMTP_PORT="${SMTP_PORT:-11025}"
PID_FILE="$REPO_DIR/site/.demo.pid"

stop() {
  if [ -f "$PID_FILE" ]; then
    kill "$(cat "$PID_FILE")" 2>/dev/null || true
    rm -f "$PID_FILE"
  fi
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}

if [ "${1:-}" = "stop" ]; then
  stop
  echo "Stopped the mail demo and the mail catcher."
  exit 0
fi

stop
docker run -d --name "$CONTAINER" --memory 256m \
  -p "127.0.0.1:${MAIL_PORT}:8025" -p "127.0.0.1:${SMTP_PORT}:1025" "$MAILPIT_IMAGE" >/dev/null

cat > "$REPO_DIR/site/accounts.json" <<'JSONEOF'
{
  "administrator": { "email": "administrator@example.com", "name": "Administrator Test" },
  "editor": { "email": "editor@example.com", "name": "Editor Test" }
}
JSONEOF

HOST=127.0.0.1 PORT="$APP_PORT" SMTP_PORT="$SMTP_PORT" nohup node "$REPO_DIR/site/server.js" > "$REPO_DIR/site/.demo.log" 2>&1 </dev/null &
echo $! > "$PID_FILE"

for i in $(seq 1 30); do
  if curl -fs "http://127.0.0.1:${APP_PORT}/health" >/dev/null 2>&1 && curl -fs "http://127.0.0.1:${MAIL_PORT}/api/v1/info" >/dev/null 2>&1; then
    break
  fi
  [ "$i" = 30 ] && { echo "The demo or the mail catcher did not answer." >&2; cat "$REPO_DIR/site/.demo.log" >&2; docker logs "$CONTAINER" >&2 || true; exit 1; }
  sleep 1
done

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=http://127.0.0.1:${APP_PORT}" >> "$GITHUB_ENV"
  echo "MAIL_URL=http://127.0.0.1:${MAIL_PORT}" >> "$GITHUB_ENV"
fi
VERSION="$(curl -fs "http://127.0.0.1:${MAIL_PORT}/api/v1/info" | python3 -c "import json,sys; print(json.load(sys.stdin)['Version'])")"
echo "The mail demo at http://127.0.0.1:${APP_PORT}, the mail catcher ${VERSION} at http://127.0.0.1:${MAIL_PORT}"
