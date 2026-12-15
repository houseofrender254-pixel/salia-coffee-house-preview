#!/usr/bin/env bash
#
# Load the Supabase values from `.env` into the environment, so the Supabase
# CLI and the shell scripts can use them without the secrets ever appearing in
# a command line.
#
# Usage:
#   . backend/scripts/supabase-env.sh && npx supabase projects list
#
# The file is read, not parsed by hand: `set -a` exports every assignment it
# contains. Nothing is printed.

set -a
# shellcheck disable=SC1091
. "$(dirname "${BASH_SOURCE[0]:-$0}")/../.env"
set +a

# The CLI wants the raw password. Take it from DATABASE_URL when it was not
# given separately, undoing the URL encoding the dashboard applies.
if [ -z "${SUPABASE_DB_PASSWORD:-}" ] && [ -n "${DATABASE_URL:-}" ]; then
  encoded=$(printf '%s' "$DATABASE_URL" | sed -E 's#^[a-z]+://[^:]+:([^@]*)@.*#\1#')
  SUPABASE_DB_PASSWORD=$(printf '%b' "$(printf '%s' "$encoded" | sed 's/%/\\x/g')")
  export SUPABASE_DB_PASSWORD
fi
