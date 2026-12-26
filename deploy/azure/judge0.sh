#!/bin/bash
# Installs Judge0 on the same VM (see integrity/docs/JUDGE0.md). Run it twice:
# the first run changes a boot setting and reboots, the second installs.
# Port 2358 stays closed to the internet: Azure only opens 22, 80 and 443.
set -eu
cd "$HOME"

if [ "$(stat -fc %T /sys/fs/cgroup)" = "cgroup2fs" ]; then
  echo 'GRUB_CMDLINE_LINUX="$GRUB_CMDLINE_LINUX systemd.unified_cgroup_hierarchy=0"' |
    sudo tee /etc/default/grub.d/99-judge0.cfg >/dev/null
  sudo update-grub
  echo "Rebooting. Reconnect in a minute and run this again."
  sudo reboot
  exit 0
fi

if [ ! -d judge0-v1.13.1 ]; then
  curl -fsSLO https://github.com/judge0/judge0/releases/download/v1.13.1/judge0-v1.13.1.zip
  unzip -q judge0-v1.13.1.zip
  cd judge0-v1.13.1
  for name in REDIS_PASSWORD POSTGRES_PASSWORD AUTHN_TOKEN; do
    sed -i "s/^$name=.*/$name=$(openssl rand -hex 32)/" judge0.conf
  done
else
  cd judge0-v1.13.1
fi

sudo docker compose up -d db redis
sleep 10
sudo docker compose up -d
echo "Put these in deploy/azure/.env on your PC, then run deploy.ps1 again:"
echo "JUDGE0_URL=http://host.docker.internal:2358"
echo "JUDGE0_TOKEN=(the AUTHN_TOKEN line in ~/judge0-v1.13.1/judge0.conf)"
