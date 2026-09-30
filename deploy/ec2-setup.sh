#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 24.04 EC2 instance: Docker Engine, the compose plugin, and a 2 GB swap file.
# Run once after connecting over SSH:  bash ec2-setup.sh   (then log out and back in)
set -euo pipefail

# Docker Engine + compose plugin from Docker's official apt repository
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

# Let the ubuntu user run docker without sudo (takes effect after logging in again)
sudo usermod -aG docker "$USER"

# A t3.micro has 1 GB of RAM; swap keeps the frontend build and MySQL from running out of memory
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

echo "Done. Log out and back in, then follow docs/deployment.md from step 5."
