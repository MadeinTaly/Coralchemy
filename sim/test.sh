#!/bin/sh
# Compila e lancia tutte le prove, o solo quelle nominate. SIM_JOBS = quante insieme.
exec python3 "$(dirname "$0")/sim.py" prove "$@"
