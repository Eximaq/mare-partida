#!/bin/sh
# Install as RELEASE/gateway, with the existing launcher at RELEASE/gateway-runtime.
set -eu
release=$(dirname "$(readlink -f "$0")")
python3 "$release/beta_release_notes.py" check "$release"
exec "$release/gateway-runtime" "$@"
