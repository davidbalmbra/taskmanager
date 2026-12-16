#!/bin/sh
# Starts the app as an unprivileged user that owns the data folder.
# Running as root (the default), it creates the folder, hands it to PUID:PGID,
# then drops to that user. Started with `--user`, it just runs the app.
set -e
DATA_DIR="${DATA_DIR:-/data}"
if [ "$(id -u)" = "0" ]; then
  PUID="${PUID:-1000}"
  PGID="${PGID:-1000}"
  mkdir -p "$DATA_DIR"
  # Only touch ownership when it's wrong, so big upload folders aren't walked on every start.
  if [ "$(stat -c %u:%g "$DATA_DIR")" != "$PUID:$PGID" ]; then
    chown -R "$PUID:$PGID" "$DATA_DIR"
  fi
  exec setpriv --reuid="$PUID" --regid="$PGID" --clear-groups "$@"
fi
exec "$@"
