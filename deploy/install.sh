#!/bin/sh
# Installs or updates GateWave's public web server as the systemd service gate-wave.
#
# Run from the repository root, after `npm run build`:
#   sudo NODE_BIN="$(command -v node)" sh deploy/install.sh
#
# It copies dist/, scripts/serve.mjs and the Node binary to /opt/gate-wave (owned by root,
# read-only for the service), installs deploy/gate-wave.service, (re)starts it and opens
# port 59500/tcp in ufw. To remove everything:
#   sudo systemctl disable --now gate-wave && sudo rm -r /opt/gate-wave \
#     /etc/systemd/system/gate-wave.service && sudo ufw delete allow 59500/tcp
set -eu

APP=/opt/gate-wave
UNIT=/etc/systemd/system/gate-wave.service
PORT=59500

fail() {
  echo "install.sh: $*" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || fail "run it with sudo."
[ -f dist/index.html ] && [ -f scripts/serve.mjs ] || fail "run it from the repository root after npm run build."
NODE_BIN=${NODE_BIN:-$(command -v node || true)}
[ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] || fail 'set NODE_BIN, e.g. sudo NODE_BIN="$(command -v node)" sh deploy/install.sh'
NODE_BIN=$(readlink -f "$NODE_BIN")

install -d -o root -g root -m 755 "$APP" "$APP/bin"
install -o root -g root -m 755 "$NODE_BIN" "$APP/bin/node"
install -o root -g root -m 644 scripts/serve.mjs "$APP/serve.mjs"

# Swap the new build in with a rename, so the old one is complete until the restart.
rm -rf "$APP/dist.new" "$APP/dist.old"
cp -R dist "$APP/dist.new"
chown -R root:root "$APP/dist.new"
chmod -R u=rwX,go=rX "$APP/dist.new"
if [ -d "$APP/dist" ]; then mv "$APP/dist" "$APP/dist.old"; fi
mv "$APP/dist.new" "$APP/dist"
rm -rf "$APP/dist.old"

install -o root -g root -m 644 deploy/gate-wave.service "$UNIT"
systemctl daemon-reload
systemctl enable gate-wave.service
systemctl restart gate-wave.service

if command -v ufw >/dev/null 2>&1; then
  ufw allow "$PORT/tcp" comment 'gate-wave'
fi

sleep 2
systemctl --no-pager --lines=5 status gate-wave.service
