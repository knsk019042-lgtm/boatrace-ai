#!/bin/sh
set -eu
if [ "${SOL_WORKER_PROFILE:-}" != /var/data/sol-profile ]; then
  echo "Worker profile must be on the persistent disk (/var/data/sol-profile)." >&2
  exit 1
fi
if ! mountpoint -q /var/data; then
  echo "Persistent disk /var/data is not mounted." >&2
  exit 1
fi
install -d -m 0700 -o pwuser -g pwuser "$SOL_WORKER_PROFILE"
exec setpriv --reuid=pwuser --regid=pwuser --init-groups node /app/scripts/server-compact-pilot.cjs
