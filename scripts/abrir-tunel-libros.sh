#!/bin/bash
# Agrega libros.iarcania.com (la librería pública) al túnel. uso: sudo bash ~/servidor/iarcania/scripts/abrir-tunel-libros.sh
# Es pública a propósito (sin Cloudflare Access). Se niega a publicar si por esa
# dirección se alcanza algo del panel personal.
set -euo pipefail
H=libros.iarcania.com
CFG=/etc/cloudflared/config.yml
[ "$(id -u)" = 0 ] || { echo "Falta sudo al inicio del comando"; exit 1; }

ver() { curl -s -o /dev/null -m 15 -w '%{http_code}' -H "Host: $H" "http://localhost:3001$1" || true; }
[ "$(ver /)" = 200 ] || { echo "ALTO: la librería no responde. No cambié nada."; exit 1; }
for p in /dashboard /dashboard/libreria /manillas /login /api/plan/hoy-texto /api/scripts/ai; do
  [ "$(ver "$p")" = 404 ] || { echo "ALTO: $p se alcanza desde $H. No cambié nada."; exit 1; }
done
echo "El panel no se ve desde $H"
if grep -q "hostname: $H" "$CFG"; then echo "Ya estaba publicada"; exit 0; fi

NUEVO=$(mktemp --suffix=.yml)
trap 'rm -f "$NUEVO"' EXIT
sed "s|^  - service: http_status:404|  - hostname: $H\n    service: http://localhost:3001\n  - service: http_status:404|" "$CFG" > "$NUEVO"
grep -q "hostname: $H" "$NUEVO" || { echo "No encontré dónde agregar la ruta. No cambié nada."; exit 1; }
cloudflared tunnel --config "$NUEVO" ingress validate
cp -p "$CFG" "$CFG.bak-libros"
cat "$NUEVO" > "$CFG"
if systemctl restart cloudflared && sleep 5 && systemctl is-active --quiet cloudflared; then
  echo "LISTO: https://$H"
else
  cat "$CFG.bak-libros" > "$CFG"; systemctl restart cloudflared
  echo "Falló el reinicio: dejé el túnel como estaba"; exit 1
fi
