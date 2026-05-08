#!/usr/bin/env bash
# Download a static ffmpeg binary into src-tauri/binaries/ with the
# Tauri sidecar naming convention (ffmpeg-<rust target triple>[.exe]).
# Source: https://github.com/eugeneware/ffmpeg-static (FFmpeg 6.0 builds)
#
# Usage:
#   ./scripts/download-ffmpeg.sh                    # detect host platform
#   ./scripts/download-ffmpeg.sh aarch64-apple-darwin
#   ./scripts/download-ffmpeg.sh x86_64-apple-darwin
#   ./scripts/download-ffmpeg.sh x86_64-pc-windows-msvc
#   ./scripts/download-ffmpeg.sh x86_64-unknown-linux-gnu

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST_DIR="$REPO_ROOT/src-tauri/binaries"
mkdir -p "$DEST_DIR"

detect_host() {
  local os arch
  case "$(uname -s)" in
    Darwin) os="apple-darwin" ;;
    Linux)  os="unknown-linux-gnu" ;;
    MINGW*|MSYS*|CYGWIN*) os="pc-windows-msvc" ;;
    *) echo "unsupported OS: $(uname -s)" >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    arm64|aarch64) arch="aarch64" ;;
    x86_64|amd64)  arch="x86_64" ;;
    *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;;
  esac
  echo "${arch}-${os}"
}

TARGET="${1:-$(detect_host)}"
echo "→ downloading ffmpeg sidecar for: $TARGET"

case "$TARGET" in
  aarch64-apple-darwin)         URL="https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-darwin-arm64.gz"; EXT="" ;;
  x86_64-apple-darwin)          URL="https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-darwin-x64.gz";   EXT="" ;;
  x86_64-pc-windows-msvc)       URL="https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-win32-x64.gz";    EXT=".exe" ;;
  x86_64-unknown-linux-gnu)     URL="https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-x64.gz";    EXT="" ;;
  aarch64-unknown-linux-gnu)    URL="https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-arm64.gz";  EXT="" ;;
  *) echo "unsupported target: $TARGET" >&2; exit 1 ;;
esac

OUT="$DEST_DIR/ffmpeg-${TARGET}${EXT}"
TMP_GZ="$(mktemp)"
trap 'rm -f "$TMP_GZ"' EXIT

curl -fL --progress-bar -o "$TMP_GZ" "$URL"
gunzip -c "$TMP_GZ" > "$OUT"
chmod +x "$OUT"

echo "✓ wrote $OUT ($(du -h "$OUT" | awk '{print $1}'))"
