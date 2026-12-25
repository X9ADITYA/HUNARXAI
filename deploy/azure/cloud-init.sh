#!/bin/bash
# Runs once when the VM is created.
set -eu
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io docker-compose-v2 unzip
usermod -aG docker azureuser
