#!/usr/bin/env bash
# One-time setup for a fresh EC2 instance: Docker Engine, the compose and buildx plugins,
# and a swap file. Works on Amazon Linux 2023 (dnf) and Ubuntu (apt).
# Run once after connecting over SSH:  bash deploy/ec2-setup.sh   (then log out and back in)
set -euo pipefail

SWAP_MB=${SWAP_MB:-1536}
CLI_PLUGINS=/usr/libexec/docker/cli-plugins

# A t3.micro has ~1 GB of RAM; without swap the frontend build runs out of memory
if ! swapon --show | grep -q /swapfile; then
  echo "Creating a ${SWAP_MB} MB swap file..."
  sudo dd if=/dev/zero of=/swapfile bs=1M count="$SWAP_MB" status=none
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile > /dev/null
  sudo swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab > /dev/null
fi

if ! command -v docker > /dev/null; then
  echo "Installing Docker..."
  if command -v dnf > /dev/null; then          # Amazon Linux 2023
    sudo dnf install -y -q docker git
  else                                          # Ubuntu / Debian
    sudo apt-get update -qq
    sudo apt-get install -y -qq docker.io git
  fi
fi
sudo systemctl enable --now docker

sudo mkdir -p "$CLI_PLUGINS"

# Compose v2+ as a CLI plugin. Amazon Linux's docker package does not ship it.
if ! sudo docker compose version > /dev/null 2>&1; then
  echo "Installing the compose plugin..."
  sudo dnf install -y -q docker-compose-plugin 2> /dev/null || \
  sudo apt-get install -y -qq docker-compose-plugin 2> /dev/null || {
    sudo curl -sSL "https://github.com/docker/compose/releases/latest/download/docker-compose-linux-$(uname -m)" \
      -o "$CLI_PLUGINS/docker-compose"
    sudo chmod +x "$CLI_PLUGINS/docker-compose"
  }
fi

# `docker compose build` needs buildx 0.17 or later, which the distribution packages do not have
if ! sudo docker buildx version 2> /dev/null | grep -qE "v0\.(1[7-9]|[2-9][0-9])|v[1-9]"; then
  echo "Installing a current buildx plugin..."
  tag=$(curl -s https://api.github.com/repos/docker/buildx/releases/latest | grep -m1 '"tag_name"' | cut -d'"' -f4)
  arch=$([ "$(uname -m)" = "aarch64" ] && echo arm64 || echo amd64)
  sudo curl -sSL "https://github.com/docker/buildx/releases/download/${tag}/buildx-${tag}.linux-${arch}" \
    -o "$CLI_PLUGINS/docker-buildx"
  sudo chmod +x "$CLI_PLUGINS/docker-buildx"
fi

# Run docker without sudo (takes effect after logging in again)
sudo usermod -aG docker "$USER" || true

echo
echo "docker:  $(sudo docker --version)"
echo "compose: $(sudo docker compose version)"
echo "buildx:  $(sudo docker buildx version)"
echo
echo "Done. Log out and back in, then follow docs/deployment.md from step 5."
