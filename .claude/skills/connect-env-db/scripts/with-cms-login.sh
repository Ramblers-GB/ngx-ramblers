#!/usr/bin/env bash
set -euo pipefail

if [[ -n "${CMS_USERNAME:-}" && -n "${CMS_PASSWORD:-}" ]]; then
  export CMS_USERNAME CMS_PASSWORD
  exec "$@"
fi

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
ENV_FILE="$ROOT/server/.env"
if [[ -z "${MONGODB_URI:-}" && ! -f "$ENV_FILE" ]]; then
  echo "with-cms-login: set CMS_USERNAME and CMS_PASSWORD to a contentAdmin member on this environment, or set MONGODB_URI / server/.env so cms.username can be looked up" >&2
  exit 1
fi

environment_for_url() {
  [[ -n "${CMS_URL:-}" ]] || return 0
  (cd "$ROOT" && ./bin/ngx-cli environments-value environments 2>/dev/null | tail -1) | CMS_URL="$CMS_URL" node -e '
    let input = "";
    process.stdin.on("data", chunk => input += chunk).on("end", () => {
      const host = new URL(process.env.CMS_URL).hostname.replace(/^www\./, "");
      const environments = JSON.parse(input || "[]");
      const match = environments.find(item => (item.customDomains || []).some(domain => domain.hostname.replace(/^www\./, "") === host))
        || environments.find(item => host === `${item.environment}.ngx-ramblers.org.uk`);
      process.stdout.write(match ? match.environment : "");
    });
  ' || true
}

site_value() {
  (cd "$ROOT" && ./bin/ngx-cli environments-value --environment "$CMS_ENVIRONMENT" "cms.$1" 2>/dev/null | tail -1) || true
}

shared_value() {
  (cd "$ROOT" && ./bin/ngx-cli environments-value "cms.$1" 2>/dev/null | tail -1) || true
}

CMS_ENVIRONMENT="${CMS_ENVIRONMENT:-$(environment_for_url)}"
SITE_USERNAME=""
SITE_PASSWORD=""
if [[ -n "$CMS_ENVIRONMENT" ]]; then
  SITE_USERNAME="$(site_value username)"
  SITE_PASSWORD="$(site_value password)"
fi
if [[ -n "$SITE_USERNAME" && -n "$SITE_PASSWORD" ]]; then
  CMS_USERNAME="$SITE_USERNAME"
  CMS_PASSWORD="$SITE_PASSWORD"
else
  CMS_USERNAME="$(shared_value username)"
  CMS_PASSWORD="$(shared_value password)"
fi
if [[ -z "$CMS_USERNAME" || -z "$CMS_PASSWORD" ]]; then
  echo "with-cms-login: no cms.username/password on this database. Export CMS_USERNAME and CMS_PASSWORD for a contentAdmin member on this environment." >&2
  exit 1
fi

export CMS_USERNAME CMS_PASSWORD
exec "$@"
