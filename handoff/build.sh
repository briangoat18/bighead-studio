#!/bin/bash
# Builds the copy of the game that goes to Bighead: the local game only, with no link to the live site.
set -e
cd "$(dirname "$0")/.."
OUT="handoff/Bighead-Studio"; rm -rf "$OUT" "$OUT.zip"; mkdir -p "$OUT"
cp -R public server.js package.json start.command start.bat README.md "$OUT/"
cp handoff/START-HERE.md "$OUT/START-HERE.md"; cp handoff/CLAUDE.md "$OUT/CLAUDE.md"
# the hosting and accounts sections are about the live site, which is not part of this copy
python3 - "$OUT/README.md" <<'PY'
import sys; p=sys.argv[1]; s=open(p).read(); i=s.find("## Putting it on a website")
if i>0: open(p,"w").write(s[:i].rstrip()+"\n")
PY
rm -f "$OUT/public/CNAME"; find "$OUT" -name .DS_Store -delete
mkdir -p "$OUT/vault"
chmod +x "$OUT/start.command"
(cd handoff && zip -qr Bighead-Studio.zip Bighead-Studio)
rm -rf "$OUT"
ls -lh handoff/Bighead-Studio.zip
