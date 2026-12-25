# Judge0 on a VPS

Steps follow the official release notes for Judge0 CE v1.13.1. Use 1.13.1 or
newer: older versions have known sandbox escapes. Not yet run by us.

1. Create an Ubuntu 22.04 server.
2. In `/etc/default/grub`, add `systemd.unified_cgroup_hierarchy=0` to
   `GRUB_CMDLINE_LINUX`, then `sudo update-grub && sudo reboot`.
3. Install Docker and Docker Compose.
4. Download and unzip
   https://github.com/judge0/judge0/releases/download/v1.13.1/judge0-v1.13.1.zip
5. In `judge0.conf` set long random values for `REDIS_PASSWORD`,
   `POSTGRES_PASSWORD` and `AUTHN_TOKEN`.
6. `docker-compose up -d db redis && sleep 10 && docker-compose up -d`
7. Set `JUDGE0_URL=http://SERVER:2358` and `JUDGE0_TOKEN` (the `AUTHN_TOKEN`
   value) for the integrity service.
8. Check: `GET /health` on the integrity service shows `"judge0": "ok"`.

## Firewall

Only the integrity service may reach port 2358. Docker bypasses `ufw`, so put
the rule in the `DOCKER-USER` chain, replacing `INTEGRITY_IP`:

    sudo iptables -I DOCKER-USER -p tcp -m conntrack --ctorigdstport 2358 ! -s INTEGRITY_IP -j DROP

This needs a fixed outgoing IP for the integrity service. Railway does not give
one by default. Either run integrity on the same VPS (then do not publish the
port at all), or enable a static outbound IP on Railway. The auth token alone is
the weaker option.
