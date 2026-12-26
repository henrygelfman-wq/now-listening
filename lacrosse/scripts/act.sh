#!/bin/sh
# Four close-ups of live play. scripts/act.sh out.png venue weather [quality]
S=$(sed "s/VEN/$2/;s/WEA/$3/" ${ACT:-scripts/act.js}); node scripts/scene.mjs "$1" "$S" ${4:-2} 1200 675 2>&1 | grep -v "GPU"
