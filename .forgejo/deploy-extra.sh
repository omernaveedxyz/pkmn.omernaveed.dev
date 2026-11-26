#!/usr/bin/env sh
set -eu
# Deploy the Durable Object sync worker on production pushes only.
if [ "${FORGEJO_EVENT_NAME:-}" = "push" ] && [ "${FORGEJO_REF_NAME:-}" = "main" ]; then
  pnpm exec wrangler deploy --config sync-worker/wrangler.toml
fi
