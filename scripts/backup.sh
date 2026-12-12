#!/usr/bin/env bash
set -euo pipefail

# Backup LKPS PostgreSQL database (custom format) and local evidence files
# into ./backups/YYYY-MM-DD/, pruning date-stamped folders older than 14 days.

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
RETAIN_DAYS="${RETAIN_DAYS:-14}"
BACKUP_DATE="${BACKUP_DATE:-$(date +%F)}"

if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL is not set (export it or define it in .env)." >&2
  exit 1
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "Error: pg_dump not found on PATH." >&2
  exit 1
fi

if ! command -v tar >/dev/null 2>&1; then
  echo "Error: tar not found on PATH." >&2
  exit 1
fi

if [[ ! "$BACKUP_DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "Error: BACKUP_DATE must be YYYY-MM-DD, got '$BACKUP_DATE'." >&2
  exit 1
fi

TARGET_DIR="${BACKUP_ROOT}/${BACKUP_DATE}"
mkdir -p "$TARGET_DIR"
mkdir -p "$STORAGE_LOCAL_PATH"

DUMP_FILE="${TARGET_DIR}/db.dump"
UPLOADS_ARCHIVE="${TARGET_DIR}/uploads.tar.gz"

echo "Backing up database to ${DUMP_FILE}..."
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --dbname="$DATABASE_URL" \
  --file="$DUMP_FILE"

echo "Backing up uploads from ${STORAGE_LOCAL_PATH} to ${UPLOADS_ARCHIVE}..."
tar -czf "$UPLOADS_ARCHIVE" -C "$STORAGE_LOCAL_PATH" .

# Prune YYYY-MM-DD backup directories strictly older than RETAIN_DAYS.
compute_cutoff_date() {
  local days="$1"
  if date -d "${days} days ago" +%F >/dev/null 2>&1; then
    date -d "${days} days ago" +%F
  elif date -v-"${days}"d +%F >/dev/null 2>&1; then
    date -v-"${days}"d +%F
  else
    node -e "const d = new Date(Date.now() - Number(process.argv[1]) * 86400000); console.log(d.toISOString().slice(0, 10));" "$days"
  fi
}

CUTOFF_DATE="$(compute_cutoff_date "$RETAIN_DAYS")"
PRUNED=0

for entry in "${BACKUP_ROOT}"/*; do
  [ -d "$entry" ] || continue
  dir_name="$(basename "$entry")"
  if [[ "$dir_name" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
    if [[ "$dir_name" < "$CUTOFF_DATE" ]]; then
      echo "Pruning expired backup directory: ${entry} (older than ${CUTOFF_DATE})"
      rm -rf "$entry"
      PRUNED=$((PRUNED + 1))
    fi
  fi
done

echo "Backup complete: ${TARGET_DIR} (pruned ${PRUNED} expired folder(s))."
