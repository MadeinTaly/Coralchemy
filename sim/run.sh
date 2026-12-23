#!/bin/sh
# Casa simulata nel browser. Argomento: velocità del tempo, 1 = reale.
exec python3 "$(dirname "$0")/sim.py" start "$@"
