#!/usr/bin/env bash
# e2e/static-checks.sh — DoD visual estático (Sprint 3 §0) sobre las pantallas tocadas en el rango.
# Uso: e2e/static-checks.sh            → archivos listados en e2e/static-checks.files (pantallas MIGRADAS al tema)
#      e2e/static-checks.sh a.tsx b.tsx → esos archivos
# Solo aplica a pantallas migradas: las que el sprint toca "de paso" (un badge, un enlace) conservan su estilo local
# hasta su migración (P2) y no entran en la lista.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "$#" -gt 0 ]; then files=("$@"); else mapfile -t files < <(grep -vE '^\s*(#|$)' e2e/static-checks.files); fi
[ "${#files[@]}" -eq 0 ] && { echo "static-checks: sin pantallas tocadas"; exit 0; }
fail=0
check() { # $1 descripción, $2 regex (grep -E)
  local out; out=$(grep -nE "$2" "${files[@]}" || true)
  if [ -n "$out" ]; then echo "FALLA: $1"; echo "$out" | sed 's/^/  /'; fail=1; else echo "OK: $1"; fi
}
check "colores literales (usar @/theme)" '#[0-9A-Fa-f]{3,8}\b|rgba?\('
check "fontSize < 12" 'fontSize: *([0-9]|1[01])([^0-9.]|$)'
check "catch silencioso" '\.catch\(\(\) *=> *(null|\{ *\}|undefined)\)'
out=$(LC_ALL=C.UTF-8 grep -nP '[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]' "${files[@]}" || true)
if [ -n "$out" ]; then echo "FALLA: emojis en código de UI"; echo "$out" | sed 's/^/  /'; fail=1; else echo "OK: sin emojis"; fi
# Pressable sin accessibilityRole (en un radio de 6 líneas)
for f in "${files[@]}"; do
  awk -v F="$f" '/<Pressable/{start=NR; buf=""} start{buf=buf $0 "\n"; if (NR-start>12 || /(^|[^=])>[[:space:]]*$/){ if (buf !~ /accessibilityRole/) printf "  %s:%d Pressable sin accessibilityRole\n", F, start; start=0 } }' "$f"
done | { out=$(cat); if [ -n "$out" ]; then echo "FALLA: Pressable sin accessibilityRole"; echo "$out"; exit 1; else echo "OK: Pressable con accessibilityRole"; fi; } || fail=1
exit "$fail"
