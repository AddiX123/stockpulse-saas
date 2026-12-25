#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="docker-compose.prod.yml"
CONF_DIR="nginx/conf.d"
CONF="$CONF_DIR/default.conf"
TEMPLATE="nginx/ssl.conf.template"
COMPOSE=(docker compose -f "$COMPOSE_FILE")

log() {
  printf '\n==> %s\n' "$*"
}

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "Missing required command: $1"
}

require_cmd docker
require_cmd openssl
require_cmd sed
require_cmd curl

docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is required (the 'docker compose' command)."
docker info >/dev/null 2>&1 || die "Docker daemon is not available. Start Docker or add your user to the docker group."

if [[ ! -f .env ]]; then
  die ".env not found. Copy .env.example to .env, then set DOMAIN, ACME_EMAIL, POSTGRES_PASSWORD, JWT_SECRET, STRIPE_WEBHOOK_SECRET, and RAZORPAY_WEBHOOK_SECRET."
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

for var in DOMAIN ACME_EMAIL POSTGRES_PASSWORD JWT_SECRET STRIPE_WEBHOOK_SECRET RAZORPAY_WEBHOOK_SECRET; do
  value="${!var:-}"
  [[ -n "$value" ]] || die "$var must be set in .env"
  case "$value" in
    *replace_me*|*change-this*|*replace-with*)
      die "$var still contains a placeholder in .env"
      ;;
  esac
done

[[ "$DOMAIN" != *" "* && "$DOMAIN" == *.* ]] || die "DOMAIN must be a public hostname such as stockpulse.example.com"
[[ "$ACME_EMAIL" == *@* ]] || die "ACME_EMAIL must be a valid email address"
[[ "${#JWT_SECRET}" -ge 32 ]] || die "JWT_SECRET must be at least 32 characters"

mkdir -p "$CONF_DIR"
[[ -f "$TEMPLATE" ]] || die "Missing $TEMPLATE"

BACKUP=""
restore_config() {
  if [[ -n "$BACKUP" && -f "$BACKUP" ]]; then
    cp "$BACKUP" "$CONF"
    "${COMPOSE[@]}" exec -T nginx nginx -s reload >/dev/null 2>&1 || true
  fi
}

apply_ssl_config() {
  local tmp
  tmp="$(mktemp "${CONF}.tmp.XXXXXX")"
  sed "s/__DOMAIN__/${DOMAIN}/g" "$TEMPLATE" > "$tmp"
  mv "$tmp" "$CONF"

  if ! "${COMPOSE[@]}" exec -T nginx nginx -t; then
    restore_config
    die "Nginx configuration test failed; the previous HTTP configuration was restored."
  fi

  "${COMPOSE[@]}" exec -T nginx nginx -s reload
  log "HTTPS configuration loaded and nginx reloaded."
}

deploy() {
  log "Building production images"
  "${COMPOSE[@]}" build

  log "Starting database, API, frontend, and the initial HTTP nginx configuration"
  "${COMPOSE[@]}" up -d db backend frontend nginx
  sleep 3

  log "Requesting or keeping a TLS certificate for $DOMAIN"
  "${COMPOSE[@]}" --profile certbot run --rm certbot certonly \
    --webroot --webroot-path /var/www/certbot \
    --domain "$DOMAIN" \
    --email "$ACME_EMAIL" \
    --agree-tos --no-eff-email --keep-until-expiring

  if [[ -f "$CONF" ]]; then
    BACKUP="$(mktemp)"
    cp "$CONF" "$BACKUP"
  fi

  log "Generating the HTTPS nginx configuration"
  apply_ssl_config

  log "Starting the production stack"
  "${COMPOSE[@]}" up -d

  log "Checking the public endpoint"
  curl -fsS --max-time 15 "https://$DOMAIN/" >/dev/null

  log "Deployment complete: https://$DOMAIN"
  cat <<EOF

Certificate renewal is managed by Certbot. Add a daily cron job if you want automatic renewal:

  0 3 * * * cd $ROOT_DIR && ./deploy.sh renew >> /var/log/stockpulse-renew.log 2>&1

Make sure ports 80 and 443 are open in the VPS firewall and that DNS for $DOMAIN points to this server.
EOF
}

renew() {
  log "Renewing TLS certificates"
  "${COMPOSE[@]}" --profile certbot run --rm certbot renew \
    --webroot --webroot-path /var/www/certbot --quiet

  apply_ssl_config
  "${COMPOSE[@]}" up -d
  log "Renewal complete: https://$DOMAIN"
}

case "${1:-deploy}" in
  deploy)
    deploy
    ;;
  renew)
    renew
    ;;
  *)
    die "Usage: $0 [deploy|renew]"
    ;;
esac
