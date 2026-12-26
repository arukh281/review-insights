#!/bin/sh
# Runs every test on a separate local database, never the one in .env.
set -e
export DATABASE_URL="${TEST_DATABASE_URL:-postgresql://$(whoami)@localhost:5432/guestwhat_test}"
export DIRECT_URL="$DATABASE_URL"
export SESSION_SECRET="test-secret-test-secret-test-secret"
export ENCRYPTION_KEY="test-key-test-key-test-key-test-key"
npx prisma migrate deploy >/dev/null
exec npx tsx --test tests/*.test.ts
