#!/bin/bash
# Builds photos.json + 600px thumbnails for one vault from a local folder of photos
# (one subfolder per gallery, e.g. ceremony/, party/).
#
# Usage:  bash tools/generate-manifest.sh <vault-id> <photos folder>
#
# Then upload the folder to the PRIVATE R2 bucket under the vault id, plus your vault.json
# (see examples/vault.json):
#   rclone sync <photos folder> r2:<bucket>/<vault-id> --progress
#   rclone copyto vault.json r2:<bucket>/<vault-id>/vault.json
set -euo pipefail
if [ $# -ne 2 ]; then echo "usage: $0 <vault-id> <photos folder>" >&2; exit 1; fi
VAULT="$1"; ROOT="$2"
case "$VAULT" in *[!a-z0-9-]*|'') echo "vault id: lowercase letters, digits and dashes only" >&2; exit 1;; esac
python3 - "$ROOT" <<'PY'
import json, os, shutil, subprocess, sys
root = sys.argv[1]
exts = ('.jpg', '.jpeg', '.png', '.webp')
galleries = {}
for g in sorted(os.listdir(root)):
    d = os.path.join(root, g)
    if g != 'thumbnails' and os.path.isdir(d):
        galleries[g] = sorted(f for f in os.listdir(d) if f.lower().endswith(exts) and not f.startswith('.'))
with open(os.path.join(root, 'photos.json'), 'w') as out:
    json.dump(galleries, out, indent=2)
def resize(src, dst):
    if shutil.which('sips'):  # macOS
        subprocess.run(['sips', '-Z', '600', src, '--out', dst], capture_output=True)
    elif shutil.which('magick') or shutil.which('convert'):  # ImageMagick
        subprocess.run([shutil.which('magick') or 'convert', src, '-resize', '600x600>', dst], capture_output=True)
    else:
        sys.exit('need `sips` (macOS) or ImageMagick to make thumbnails')
for g, files in galleries.items():
    os.makedirs(os.path.join(root, 'thumbnails', g), exist_ok=True)
    made = 0
    for f in files:
        thumb = os.path.join(root, 'thumbnails', g, f)
        if not os.path.exists(thumb):
            resize(os.path.join(root, g, f), thumb)
            made += 1
    print(f'{g}: {len(files)} photo(s), {made} new thumbnail(s)')
PY
echo "Next: upload to the PRIVATE bucket under '$VAULT/' (see the comments at the top of this script)."
