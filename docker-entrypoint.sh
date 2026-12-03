#!/bin/sh
set -e
# Hosted volumes are often mounted root-owned; give the app user access, then drop root.
mkdir -p "$DATA_DIR"
chown -R app:app "$DATA_DIR"
exec su-exec app "$@"
