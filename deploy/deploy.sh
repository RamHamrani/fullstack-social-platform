#!/usr/bin/env bash
# Update the site on the EC2 server: pull the latest code, rebuild, and restart the containers.
# Run from anywhere inside the repository:  ./deploy/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."

git pull --ff-only
docker compose up -d --build
docker image prune -f
docker compose ps
