#!/usr/bin/env bash
{
  for f in index.html styles/*.css js/*.js js/audio/*.js js/core/*.js js/input/*.js js/physics/*.js js/render/*.js js/ui/*.js; do
    [ -f "$f" ] || continue
    ext="${f##*.}"
    echo "## \`$f\`"
    echo ""
    echo "\`\`\`$ext"
    cat "$f"
    echo ""
    echo "\`\`\`"
    echo ""
  done
} > code.md
ls -lh code.md
