#!/bin/bash
# Double-click this file to start the Leo Planet server + an internet link for friends.
cd "$(dirname "$0")" || exit 1
RT=".runtime"; mkdir -p "$RT"
ARCH=$(uname -m)

# Pinned tool versions + their official SHA-256 checksums (downloads are checked before use).
BUN_VER="bun-v1.4.4"
BUN_SHA_ARM="c240d7f0ccb90c263a849fcdb09b7ee62630d921348ed6aafda86b9d577bc510"
BUN_SHA_X64="50a3491f73abc2fe81673171a85762d3bc2cc1680ccecadd983de99adf77977e"
CF_VER="2026.10.0"
CF_SHA_ARM="a2f79ff7b9420aa537d74af239f376da170bbabeb529aec416002adac6a72e70"
CF_SHA_X64="903845b81828c8cb3c5d13d816a2de71c06a3da5785469df8eb0e1b736d92f9f"

say() { printf "\n\033[1;35m%s\033[0m\n" "$1"; }
check_sha() { # file expected
  local got; got=$(shasum -a 256 "$1" | cut -d' ' -f1)
  if [ "$got" != "$2" ]; then echo "Checksum mismatch for $1 — the download is not the official file. Stopping."; rm -f "$1"; read -r; exit 1; fi
}

# ---------- runtime: portable Bun (preferred) or Node 22.13+ ----------
if [ ! -x "$RT/bun" ] || [ "$(cat "$RT/bun.version" 2>/dev/null)" != "$BUN_VER" ]; then
  say "Downloading the Bun runtime ($BUN_VER) from GitHub…"
  if [ "$ARCH" = "arm64" ]; then B=bun-darwin-aarch64; S=$BUN_SHA_ARM; else B=bun-darwin-x64; S=$BUN_SHA_X64; fi
  if curl -fL "https://github.com/oven-sh/bun/releases/download/$BUN_VER/$B.zip" -o "$RT/bun.zip"; then
    check_sha "$RT/bun.zip" "$S"
    (cd "$RT" && unzip -oq bun.zip && mv -f "$B/bun" bun && rm -rf "$B" bun.zip && chmod +x bun) && echo "$BUN_VER" > "$RT/bun.version"
  fi
fi
if [ -x "$RT/bun" ]; then RUN="$RT/bun"
elif command -v node >/dev/null 2>&1 && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; then RUN="node"
else echo "Could not get a runtime (no internet?). Try again later."; read -r; exit 1; fi

# ---------- cloudflared for the friends link ----------
if [ ! -x "$RT/cloudflared" ] || [ "$(cat "$RT/cloudflared.version" 2>/dev/null)" != "$CF_VER" ]; then
  say "Downloading cloudflared $CF_VER from GitHub…"
  if [ "$ARCH" = "arm64" ]; then C=cloudflared-darwin-arm64.tgz; S=$CF_SHA_ARM; else C=cloudflared-darwin-amd64.tgz; S=$CF_SHA_X64; fi
  if curl -fL "https://github.com/cloudflare/cloudflared/releases/download/$CF_VER/$C" -o "$RT/cf.tgz"; then
    check_sha "$RT/cf.tgz" "$S"
    (cd "$RT" && tar -xzf cf.tgz && rm -f cf.tgz && chmod +x cloudflared) && echo "$CF_VER" > "$RT/cloudflared.version"
  fi
fi

# ---------- permanent friends link: Tailscale Funnel (if Tailscale is installed and logged in) ----------
# One-time setup: install Tailscale for Mac (tailscale.com/download), log in, start this file;
# the first time, open the approval link it shows to allow Funnel. After that the link never changes.
TS=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale; do
  if command -v "$c" >/dev/null 2>&1; then TS="$c"; break; fi
done
funnel_on() { local s; s=$("$TS" funnel status 2>/dev/null); echo "$s" | grep -q '127.0.0.1:3000' && echo "$s" | grep -q 'Funnel on'; }
TS_URL=""
if [ -n "$TS" ] && "$TS" status >/dev/null 2>&1; then
  if ! funnel_on; then
    say "Turning on the permanent friends link (Tailscale Funnel)…"
    : > "$RT/funnel.log"
    "$TS" funnel --bg --yes 3000 > "$RT/funnel.log" 2>&1 &
    FPID=$!; for i in $(seq 1 10); do kill -0 $FPID 2>/dev/null || break; sleep 1; done; kill $FPID 2>/dev/null
    APPROVE=$(grep -o 'https://login\.tailscale\.com/[^ ]*' "$RT/funnel.log" | head -1)
    if [ -n "$APPROVE" ]; then
      echo "   One-time step: allow Funnel for this Mac in the page that opens, then start Leo Planet again."
      open "$APPROVE"
    fi
  fi
  if funnel_on; then
    TS_URL=$("$TS" funnel status 2>/dev/null | grep -o 'https://[a-z0-9.-]*\.ts\.net' | head -1)
  fi
fi
[ -n "$TS_URL" ] && export LEO_PROXY=tailscale

# ---------- optional: Claude for Neuro Lab text goals ----------
# The API key is read from the macOS Keychain, never from the repo. One-time setup in Terminal:
#   security add-generic-password -s leo-planet-anthropic -a "$USER" -w
# (it asks for the key and stores it in your login Keychain). Remove: security delete-generic-password -s leo-planet-anthropic
# Without a key Neuro Lab still understands goals offline (cards + keyword parser).
# Fallback if the Keychain is not usable: put the key alone in ~/.config/leo-planet/anthropic.key (chmod 600).
if [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  K=$(security find-generic-password -s leo-planet-anthropic -w 2>/dev/null || true)
  KF="$HOME/.config/leo-planet/anthropic.key"
  if [ -z "$K" ] && [ -f "$KF" ]; then chmod 600 "$KF" 2>/dev/null; K=$(tr -d ' \r\n' < "$KF"); fi
  if [ -n "$K" ]; then export ANTHROPIC_API_KEY="$K"; say "🪰 Neuro Lab: Claude text goals are on"; fi
  unset K KF
fi

# ---------- start ----------
say "🪐 Starting LEO PLANET…"
"$RUN" dist/server.mjs &
SERVER_PID=$!
caffeinate -ims -w $SERVER_PID &   # keep the Mac (and the disk) awake while the server runs, also on power with the display off
cleanup() { kill $SERVER_PID $TUNNEL_PID 2>/dev/null; wait $SERVER_PID 2>/dev/null; say "Server stopped. Bye!"; }
trap cleanup EXIT INT TERM
for i in $(seq 1 30); do curl -s -o /dev/null http://127.0.0.1:3000/ && break; sleep 0.3; done
sleep 0.5
if ! kill -0 $SERVER_PID 2>/dev/null; then
  say "The server did not start. Is another Leo Planet window already open? Close it (or use it) and try again."
  read -r; trap - EXIT; exit 1
fi
cfg() { sed -n "s/.*\"$1\": *\"\([^\"]*\)\".*/\1/p" data/config.json; }
PASS=$(cfg password)
LOCAL="http://localhost:3000/#pass=$PASS"
open "$LOCAL"

FRIENDS="$TS_URL"
if [ -z "$FRIENDS" ] && [ -x "$RT/cloudflared" ]; then
  : > "$RT/tunnel.log"
  "$RT/cloudflared" tunnel --no-autoupdate --url http://localhost:3000 > "$RT/tunnel.log" 2>&1 &
  TUNNEL_PID=$!
  for i in $(seq 1 30); do
    FRIENDS=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$RT/tunnel.log" | head -1)
    [ -n "$FRIENDS" ] && break
    sleep 1
  done
fi

links() {
  echo ""
  echo "  ┌──────────────────────────────────────────────────────────────┐"
  echo "  │  LEO PLANET is running. Keep this window open while you play. │"
  echo "  └──────────────────────────────────────────────────────────────┘"
  echo "   You (this Mac):   http://localhost:3000/#pass=$PASS"
  if [ -n "$FRIENDS" ]; then
    echo "   Friends link:     $FRIENDS/#pass=$PASS"
    printf "%s" "$FRIENDS/#pass=$PASS" | pbcopy
    echo "   (Friends link is copied — paste it to your friends in a chat.)"
    if [ -n "$TS_URL" ]; then echo "   This link is PERMANENT (Tailscale Funnel) — friends can bookmark it."
    else echo "   This link changes every start. For a permanent one: install Tailscale (see README)."; fi
  else
    echo "   Friends link: not available (no internet or cloudflared failed). See $RT/tunnel.log"
  fi
  echo "   Room password:    $PASS"
  echo ""
  echo "   Host commands: type  help  and press Enter (players, kick, resetpin, backup…)."
  echo "   To stop: close this window or press Ctrl+C."
}
links

# ---------- host console ----------
TOKEN=$(cfg adminToken)
while kill -0 $SERVER_PID 2>/dev/null; do
  if ! read -r -e CMD; then wait $SERVER_PID; break; fi
  [ -z "$CMD" ] && continue
  curl -s -X POST -H "x-admin-token: $TOKEN" --data-binary "$CMD" http://127.0.0.1:3000/admin
  if [ "$CMD" = "newpassword" ]; then PASS=$(cfg password); links; fi
done
