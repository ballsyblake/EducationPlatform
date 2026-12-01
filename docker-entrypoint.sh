#!/bin/sh
# Container start-up: get the database into a usable state, then serve.
set -e

# Two supported shapes:
#   1. Hosted database (Turso): set DATABASE_URL=libsql://… and TURSO_AUTH_TOKEN.
#      Nothing is written to disk, so any free host works.
#   2. Local SQLite file: leave DATABASE_URL unset and mount a disk at DATA_DIR.
case "${DATABASE_URL}" in
  libsql:*|https:*|wss:*)
    echo "[boot] database: hosted (${DATABASE_URL%%\?*})"
    ;;
  "")
    DATA_DIR="${DATA_DIR:-/data}"
    export DATABASE_URL="file:${DATA_DIR}/coach-lms.db"
    mkdir -p "${DATA_DIR}"
    echo "[boot] database: local file at ${DATA_DIR} (mount a disk here)"
    ;;
  *)
    echo "[boot] database: ${DATABASE_URL}"
    ;;
esac

# One process for the things that have to happen before we serve:
#
#   1. Apply any migrations this image ships that the database hasn't seen.
#      Only ever moves forward — nothing is reset or dropped. Not
#      `prisma migrate deploy`: that can't talk to a hosted libSQL URL.
#   2. Make sure ADMIN_EMAILS can always sign in, printing a link when they
#      can't.
#   3. Create the coursework the diplomas themselves require on any course
#      that owes it.
#
# Separate `npx tsx` calls used to do this, which meant a Node start, a
# TypeScript transpile and a database connection each before the server began
# listening. On a host that sleeps idle instances, that whole cost lands on
# whoever opens the site next.
#
# `./node_modules/.bin/…` rather than `npx`, which spends a few hundred
# milliseconds resolving a package that is already right there.
echo "[boot] preparing the database…"
./node_modules/.bin/tsx scripts/boot.ts

# The B Diploma registers, when B_DIPLOMA_IMPORT_2026 is set — in the
# background, because it must not hold up the port opening.
#
# The club development season import used to run here too, and before that
# inside boot: against the hosted database it took over fourteen minutes, the
# host stopped scanning for an open port after five, and the deploy was killed
# half-loaded. Nothing about an import of real people's records is a
# prerequisite for serving, so none of them behave like one — started here,
# left running as a child of the server process below, and writing their own
# progress to the same logs.
#
# `&` before `exec`: the exec replaces this shell with the server, and the
# already-started child carries on regardless.
if [ -n "${B_DIPLOMA_IMPORT_2026}" ]; then
  ./node_modules/.bin/tsx scripts/import-courses.ts &
fi

# The post-course support register, when SUPPORT_IMPORT_2026 is set. Same
# shape and same reason again — and this one's data is not in the image:
# SUPPORT_DATA_FILE points at it, which on Render is a Secret File.
if [ -n "${SUPPORT_IMPORT_2026}" ]; then
  ./node_modules/.bin/tsx scripts/import-support-cases.ts &
fi

echo "[boot] starting server on port ${PORT:-3000}"
exec ./node_modules/.bin/next start --port "${PORT:-3000}" --hostname 0.0.0.0
