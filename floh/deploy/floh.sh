#!/usr/bin/env bash
# Met Floh en ligne sur le serveur (ou le met à jour).
# Usage (dans /opt/overmaxx/floh) : ./deploy/floh.sh
# Arrêter Floh : docker stop floh   ·   Voir ce qu'il fait : docker logs -f floh
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="$(pwd)/floh.env"
if [ ! -f "$ENV_FILE" ]; then
  cp floh.env.example "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo "✅ Fichier de réglages créé : $ENV_FILE"
  echo "   Remplis-le (nano $ENV_FILE), puis relance ./deploy/floh.sh"
  exit 0
fi
for v in DISCORD_TOKEN DISCORD_GUILD_ID; do
  if [ -z "$(grep -E "^$v=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"' | xargs)" ]; then
    echo "⚠️  $v est vide dans floh.env (nano $ENV_FILE)"; exit 1
  fi
done
# La clé partagée avec le site OVM Online : reprise du fichier de réglages du site si elle manque ici.
SITE_ENV="$(pwd)/../paiement/overmaxx.env"
if [ -z "$(grep -E '^FLOH_CLE=' "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"' | xargs)" ] && [ -f "$SITE_ENV" ]; then
  cle=$(grep -E '^FLOH_CLE=' "$SITE_ENV" | tail -1 | cut -d= -f2- | tr -d '"' | xargs)
  if [ -n "$cle" ]; then
    sed -i '/^FLOH_CLE=/d' "$ENV_FILE"; echo "FLOH_CLE=$cle" >> "$ENV_FILE"
    grep -qE '^SITE_URL=' "$ENV_FILE" || echo "SITE_URL=https://overmaxx.online" >> "$ENV_FILE"
    echo "✅ Floh est relié au site (clé reprise de overmaxx.env)."
  fi
fi
echo "▶ Construction de Floh…"
docker build -q -t floh . >/dev/null
docker rm -f floh >/dev/null 2>&1 || true
docker run -d --name floh --restart unless-stopped --env-file "$ENV_FILE" -v floh_data:/data floh >/dev/null
sleep 5
if docker ps --filter name=^floh$ --filter status=running -q | grep -q .; then
  echo "✅ Floh tourne. Ses dernières lignes :"
  docker logs --tail 5 floh
else
  echo "❌ Floh s'est arrêté. Voici pourquoi :"
  docker logs --tail 20 floh
  exit 1
fi
