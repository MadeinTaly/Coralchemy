#!/bin/sh
# Compila le regole del dosatore per il browser. ZIG = eseguibile di zig 0.13.
set -e
cd "$(dirname "$0")"
Z=${ZIG:-$(ls -d "${CORALCHEMY_TOOLS:-$HOME/.cache/coralchemy-tools}"/zig-*/zig | tail -1)}
"$Z" c++ -target wasm32-wasi -mexec-model=reactor -nostdinc++ -std=c++17 -Oz -s -fno-exceptions -fno-rtti -I../node/src engine.cpp -o core.wasm
ls -l core.wasm
