#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 1
{
  find . \
    -path './.git' -prune -o \
    -path './node_modules' -prune -o \
    -path './dist' -prune -o \
    -path './flight-logs' -prune -o \
    -path './assets' -prune -o \
    -path './js/vendor' -prune -o \
    -type f \
    ! -name 'pigeon_sim_code.md' \
    ! -name 'current_diffs' \
    ! -name 'package-lock.json' \
    ! -name '*.png' ! -name '*.jpg' ! -name '*.jpeg' ! -name '*.webp' ! -name '*.gif' \
    ! -name '*.mp3' ! -name '*.m4a' ! -name '*.wav' ! -name '*.ogg' \
    ! -name '.DS_Store' \
    -print | sort | sed 's|^\./||' | while IFS= read -r f; do
      ext="${f##*.}"
      [ "$ext" = "$f" ] && ext="text"
      echo "## \`$f\`"
      echo ""
      echo "\`\`\`$ext"
      cat "$f"
      echo ""
      echo "\`\`\`"
      echo ""
    done
} > pigeon_sim_code.md
ls -lh pigeon_sim_code.md
