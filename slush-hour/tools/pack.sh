#!/bin/sh
# pack.sh <raw dir> : raw GLBs -> compressed public/models
set -e; cd "$(dirname "$0")/.."; R=$1; N="--flatten false --join false --palette false --instance false --simplify false --prune false"; O="--compress meshopt $N"
# player and bike stay unquantised: their nodes are posed by code and need clean transforms
npx gltf-transform optimize "$R/pl/player_raw.glb" public/models/player.glb --compress false $N --texture-compress webp --texture-size 1024
npx gltf-transform optimize "$R/bike.glb" public/models/bike.glb --compress false $N
npx gltf-transform optimize "$R/props.glb" public/models/props.glb $O
npx gltf-transform optimize "$R/cars.glb" public/models/cars.glb $O
for c in idle look walk run sprint; do npx gltf-transform optimize "$R/pl/_tmp/clip_$c.glb" public/models/clip_$c.glb $O; done
