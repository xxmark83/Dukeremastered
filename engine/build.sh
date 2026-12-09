#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
checkout="$(mktemp -d)"
git clone https://github.com/DigitalCyberSoft/eduke32-wasm "$checkout"
cd "$checkout"
git checkout 6fef34c698c40706e88e025f3abcbecf8f00bfc5
git apply "$root/engine/world-frame.patch"
make PLATFORM=EMSCRIPTEN EM_SINGLE_FILE=0 NETDUKE32=1 GAME_DATA= obj=obj-net -j4
cp eduke32.js eduke32.wasm "$root/public/engine/"
tar czf "$root/public/engine/source.tar.gz" --exclude='*.bmp' --exclude='*.ico' --exclude='*.png' source Common.mak GNUmakefile platform/emscripten/net/seam_library.js
