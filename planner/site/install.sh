#!/bin/bash
# Copies the planner into a website checkout: site/install.sh <path to its app folder>
set -e; here=$(cd "$(dirname "$0")/.." && pwd); app=$1
mkdir -p "$app/public/img" "$app/src/routes/api"
cp -r "$here/site/public/." "$app/public/"; cp "$here"/{style.css,masks.css,data.js,sky.js,app.js} "$app/public/"; cp "$here"/img/* "$app/public/img/"
mkdir -p "$app/public/filmroom"; cp "$here"/film/{engine.js,sim.js,plays.js,film.js,film.css,three.module.min.js,three.LICENSE.txt} "$app/public/filmroom/"; cp "$here/film/film.html" "$app/src/film.html"
cp "$here/site/planner.html" "$app/src/planner.html"
cp "$here/site/server/planner.server.ts" "$app/src/lib/"; cp "$here/site/server/data.ts" "$app/src/routes/api/data.ts"; cp "$here/site/server/index.tsx" "$app/src/routes/index.tsx"; cp "$here/site/server/film.tsx" "$app/src/routes/film.tsx"; cp "$here/site/server/0002_planner.sql" "$app/migrations/"
