#!/usr/bin/env bash
# Compact dev commands for WSL + Docker Desktop + Windows Ollama.
# Output is intentionally short so AI assistants spend fewer tokens reading it.
set -uo pipefail
cd "$(dirname "$0")"

# Without Docker Desktop's WSL integration, fall back to its socket for
# read-only commands. Bind mounts of /mnt/c then resolve inside the Docker VM
# (an empty ./data), so commands that start containers are refused.
FALLBACK=0
if ! command -v docker >/dev/null 2>&1; then
  DD=/mnt/wsl/docker-desktop
  if [ -x "$DD/cli-tools/usr/bin/docker" ]; then
    FALLBACK=1
    export PATH="$DD/cli-tools/usr/bin:$PATH"
    export DOCKER_HOST="unix://$DD/shared-sockets/guest-services/docker.proxy.sock"
    mkdir -p "$HOME/.docker/cli-plugins"
    ln -sf "$DD"/cli-tools/usr/local/lib/docker/cli-plugins/docker-* "$HOME/.docker/cli-plugins/"
  fi
fi
need_integration() {
  if [ "$FALLBACK" = 1 ]; then
    echo "Enable Docker Desktop > Settings > Resources > WSL integration > Ubuntu, then retry."
    exit 1
  fi
}

APP=http://localhost:8080
env_get() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2-; }
windows_host() { ip route | awk '/default/{print $3; exit}'; }

case "${1:-help}" in
  up)      # build image and start in background
    need_integration
    docker compose up -d --build --quiet-pull 2>&1 | grep -Ei 'error|failed|TS[0-9]{4}|Container ' | tail -15
    sleep 2; "$0" status ;;
  down)    docker compose down 2>&1 | tail -3 ;;
  restart) need_integration; docker compose restart api 2>&1 | tail -2; sleep 2; "$0" status ;;
  logs)    docker compose logs --tail "${2:-40}" api 2>&1 ;;
  build)   # frontend tsc + vite and backend image, errors only
    docker compose build api 2>&1 | grep -Ei 'error|failed|TS[0-9]{4}' | head -30
    echo "build exit=${PIPESTATUS[0]}" ;;
  check)   # fast syntax check, no Docker needed
    python3 -m py_compile server/app.py && echo "py ok" ;;
  status)
    printf 'docker:  '; docker info --format '{{.ServerVersion}}' 2>/dev/null || echo "unreachable (start Docker Desktop)"
    printf 'api:     '; docker compose ps --format '{{.Name}} {{.Status}}' 2>/dev/null | head -1; echo
    printf 'health:  '; curl -s -m 3 "$APP/api/health" || echo "down"; echo
    printf 'ollama:  '; curl -s -m 3 -o /dev/null -w '%{http_code}\n' "http://$(windows_host):11434/api/tags" || echo "unreachable"
    echo "model:   $(env_get AI_PROVIDER) / $(env_get OLLAMA_MODEL)" ;;
  ai)      # generate a plan for the first trip, print a short preview
    trip=$(python3 -c "import sqlite3;print(sqlite3.connect('data/travel.db').execute('select id from trips limit 1').fetchone()[0])")
    curl -s -m 320 -X POST "$APP/api/trips/$trip/ai/plan" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['provider'],d['model']);print(d['result'][:${2:-600}])" ;;
  *)
    echo "usage: ./dev.sh up|down|restart|logs [n]|build|check|status|ai [chars]" ;;
esac
