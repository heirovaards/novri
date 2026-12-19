#!/usr/bin/env bash
set -euo pipefail

# Restore LKPS PostgreSQL database (custom format) and local evidence files
# from ./backups/<YYYY-MM-DD>/.

usage() {
  echo "Usage: $0 <YYYY-MM-DD>" >&2
  exit 1
}

if [ $# -lt 1 ]; then
  usage
fi

BACKUP_DATE="$1"
if [[ ! "$BACKUP_DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "Error: date argument must be YYYY-MM-DD, got '$BACKUP_DATE'." >&2
  usage
fi

load_env_var() {
  local key="$1"
  local env_file="${ENV_FILE:-.env}"
  if [ ! -f "$env_file" ]; then
    return 0
  fi
  local line
  line=$(grep -E "^${key}=" "$env_file" | tail -n 1 | tr -d '\r' || true)
  if [ -n "$line" ]; then
    local val="${line#*=}"
    val="${val%\"}"
    val="${val#\"}"
    val="${val%\'}"
    val="${val#\'}"
    printf '%s' "$val"
  fi
}

DATABASE_URL="${DATABASE_URL:-$(load_env_var DATABASE_URL)}"
STORAGE_LOCAL_PATH="${STORAGE_LOCAL_PATH:-$(load_env_var STORAGE_LOCAL_PATH)}"
STORAGE_LOCAL_PATH="${STORAGE_LOCAL_PATH:-./.data/uploads}"
BACKUP_ROOT="${BACKUP_ROOT:-./backups}"

if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL is not set (export it or define it in .env)." >&2
  exit 1
fi

if [ -z "$STORAGE_LOCAL_PATH" ] || [ "$STORAGE_LOCAL_PATH" = "/" ] || [ "$STORAGE_LOCAL_PATH" = "." ]; then
  echo "Error: refusing to restore into unsafe STORAGE_LOCAL_PATH='$STORAGE_LOCAL_PATH'." >&2
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "Error: pg_restore not found on PATH." >&2
  exit 1
fi

if ! command -v tar >/dev/null 2>&1; then
  echo "Error: tar not found on PATH." >&2
  exit 1
fi

SOURCE_DIR="${BACKUP_ROOT}/${BACKUP_DATE}"
DUMP_FILE="${SOURCE_DIR}/db.dump"
UPLOADS_ARCHIVE="${SOURCE_DIR}/uploads.tar.gz"

if [ ! -f "$DUMP_FILE" ]; then
  echo "Error: database dump not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [ ! -f "$UPLOADS_ARCHIVE" ]; then
  echo "Error: uploads archive not found: ${UPLOADS_ARCHIVE}" >&2
  exit 1
fi

echo "Restoring database from ${DUMP_FILE}..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --dbname="$DATABASE_URL" \
  "$DUMP_FILE"

echo "Restoring uploads from ${UPLOADS_ARCHIVE} into ${STORAGE_LOCAL_PATH}..."
mkdir -p "$STORAGE_LOCAL_PATH"
find "$STORAGE_LOCAL_PATH" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
tar -xzf "$UPLOADS_ARCHIVE" -C "$STORAGE_LOCAL_PATH"

echo "Restore complete from ${SOURCE_DIR}."
