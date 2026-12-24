#!/bin/sh
# Prove delle regole sul computer. CXX sceglie il compilatore.
set -e
cd "$(dirname "$0")"
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
for t in test_*.cpp; do
  ${CXX:-g++} -std=c++17 -Wall -Wextra -UNDEBUG -I../node/src -I"${ARDUINOJSON:-$HOME/Arduino/libraries/ArduinoJson}/src" "$t" -o "$out/t"
  "$out/t"
done
node test_look.mjs
