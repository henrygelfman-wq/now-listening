#!/bin/sh
# fetch_map.sh <out dir>: OpenStreetMap extract (ODbL) + bare-earth heights (Mapzen/Tilezen terrain tiles, contains Environment Agency LIDAR, OGL)
set -e; O=$1; mkdir -p "$O/dem"; B="51.4975,-0.1330,51.5105,-0.1125"
Q="[out:json][timeout:90];(way($B);relation[\"type\"=\"multipolygon\"]($B);relation[\"type\"=\"building\"]($B);node[\"natural\"=\"tree\"]($B);node[\"highway\"]($B);node[\"amenity\"]($B);node[\"shop\"]($B););out body;>;out skel qt;"
curl -sf -m 120 -A slush-hour-map-build --data-urlencode "data=$Q" https://overpass.kumi.systems/api/interpreter -o "$O/raw.json" || curl -sf -m 120 -A slush-hour-map-build --data-urlencode "data=$Q" https://overpass-api.de/api/interpreter -o "$O/raw.json"
for x in 16371 16372 16373; do for y in 10895 10896 10897; do curl -sf -o "$O/dem/${x}_$y.png" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/15/$x/$y.png"; done; done
