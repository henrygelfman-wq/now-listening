#!/bin/bash
# scripts/shots.sh <camera> <quality> venue... : one settled-offence picture per venue
cd "$(dirname "$0")/.."; cam=$1; q=$2; shift 2
declare -A H=([campus]=graniteford [woods]=ashgrove [coast]=calloway [night]=eastwick [snow]=millbrook [championship]=calloway)
for v in "$@"; do node scripts/scene.mjs shots/v-$v-$cam.png "T.settings.camera='$cam'; const h=T.TEAMS.find(t=>t.venue==='$v')||T.TEAMS[0]; const G=start({venue:'$v',home:h.id,away:h.id==='calloway'?'ashgrove':'calloway',weather:'$v'==='snow'?'snow':'$v'==='woods'?'overcast':'clear'}); const m=G.m; let n=0; while(n++<20000){G.step(); if(n%2)G.v.update(1,1/30,1/30); if(m.holder()&&m.holder().team===0&&m.dir[0]*m.ball.x>20&&m.possT>5) break;} G.hud.feedEl&&0; draw(G,1/60,3); return ['$v',n,T.perf().calls,T.perf().tris]" $q; done
