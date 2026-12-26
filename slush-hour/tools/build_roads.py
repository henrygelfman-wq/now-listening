"""build_roads.py <dir from fetch_map.sh> <public/map> : drivable lanes and footpaths as graphs, for traffic and pedestrians."""
import sys,json,math,collections,numpy as np
from PIL import Image
from shapely.geometry import *
from shapely.ops import unary_union
from shapely.strtree import STRtree
SRC,OUT=sys.argv[1:3];LA,LO,ML,MO=51.504,-.12275,111256.,69440.;HALF=704;EDGE=HALF-14
E=json.load(open(SRC+'/raw.json'))['elements'];N={};T={};W=[]
for e in E:
    if e['type']=='node':
        N[e['id']]=((e['lon']-LO)*MO,-(e['lat']-LA)*ML)
        if e.get('tags'):T[e['id']]=e['tags']
    elif e['type']=='way' and e.get('tags'):W.append(e)
W=list({w['id']:w for w in W}.values());num=lambda s:float(str(s).split(';')[0].replace('m','').strip()) if s and str(s)[0].isdigit() else None
def under(t):
    l=num(str(t.get('layer','0')).replace('-','n')) or 0
    return str(t.get('layer','')).startswith('-') or t.get('tunnel') not in(None,'no') or t.get('location')=='underground' or t.get('indoor') in('yes','room','area','corridor')
idx=json.load(open(OUT+'/index.json'));names=idx['names'];nm={n:i for i,n in enumerate(names)}
ice=np.array(Image.open(OUT+'/ice.png').convert('L'));mask=np.array(Image.open(OUT+'/mask.png').convert('RGB'))
def wet(x,z):return ice[min(max(int(z+HALF),0),2*HALF-1),min(max(int(x+HALF),0),2*HALF-1)]>240
def sdf(x,z):return (int(mask[min(max(int(z+HALF),0),2*HALF-1),min(max(int(x+HALF),0),2*HALF-1),0])-128)/12
DK=[LineString([d['a'],d['b']]).buffer(d['w']/2,cap_style=2) for d in idx['decks']];dk=unary_union(DK)
bld=[]
for w in W:
    t=w['tags']
    if ('building' in t or 'building:part' in t) and t.get('building')!='roof' and not under(t) and (num(t.get('min_height')) or 0)<2.6:
        p=[N[k] for k in w['nodes'] if k in N]
        if len(p)>3:
            g=Polygon(p).buffer(0)
            if g.area>4:bld.append(g)
bt=STRtree(bld);inb=lambda g:any(bld[k].intersection(g).length>1.2 for k in bt.query(g))
inside=lambda p:abs(p[0])<EDGE and abs(p[1])<EDGE
def graph(ways,brk,bad):
    """split at junctions, keep only what's on the map -> nodes, edges[(a,b,pts,way)]"""
    deg=collections.Counter()
    for w in ways:
        for k in w['nodes']:deg[k]+=1
        deg[w['nodes'][0]]+=1;deg[w['nodes'][-1]]+=1
    out=[]
    for w in ways:
        cur=[]
        for k in w['nodes']:
            if k not in N or not inside(N[k]):
                if len(cur)>1:out.append((cur,w))
                cur=[];continue
            cur.append(k)
            if len(cur)>1 and (deg[k]>1 or k in brk):out.append((cur,w));cur=[k]
        if len(cur)>1:out.append((cur,w))
    return [(a,w) for a,w in out if len(a)>1 and not bad([N[k] for k in a],w)]
def comps(ed,di=False):
    f=collections.defaultdict(set)
    for a,b in ed:f[a].add(b);f[b].add(a)
    seen={};best=set()
    for s in list(f):
        if s in seen:continue
        st=[s];c=set()
        while st:
            q=st.pop()
            if q in c:continue
            c.add(q);seen[q]=1;st+=f[q]-c
        if len(c)>len(best):best=c
    return best
cm=lambda v:int(round(v*100))
def pack(G,meta):
    ids={};nodes=[];edges=[]
    def nid(k):
        if k not in ids:ids[k]=len(nodes);t=T.get(k,{});nodes.append([cm(N[k][0]),cm(N[k][1]),meta(k)])
        return ids[k]
    for a,w,ex in G:
        p=[N[k] for k in a];L=LineString(p).simplify(.25);edges.append([nid(a[0]),nid(a[-1])]+ex+[[cm(v) for q in L.coords for v in q]])
    return dict(n=nodes,e=edges)
# ---- driving
HW={'primary':3,'primary_link':3,'secondary':3,'tertiary':2,'tertiary_link':2,'unclassified':1,'residential':1}
rw=[w for w in W if w['tags'].get('highway') in HW and not under(w['tags']) and w['tags'].get('access') not in('no','private') and w['tags'].get('motor_vehicle') not in('no','private')]
sig={k for k,t in T.items() if t.get('highway')=='traffic_signals'}
def overwater(p,w):
    L=LineString(p);return any(wet(q.x,q.y) and not dk.covers(q) for q in(L.interpolate(s) for s in np.arange(0,L.length+.1,3)))
G=[]
for a,w in graph(rw,set(),overwater):
    t=w['tags'];o=t.get('oneway');one=o in('yes','true','1','-1') or t.get('junction')=='roundabout';n=int(num(t.get('lanes')) or (1 if one else 2))
    if o=='-1':a=a[::-1]
    k=t['highway'];wd=num(t.get('width')) or max(4.2,n*3.25+.6)
    if one:f,b=n,0
    else:f=b=max(1,n//2)
    G.append((a,w,[min(f,3),min(b,3),cm(min(wd,15)),HW[k],nm.get(t.get('name'),-1)]))
# traffic needs somewhere to go: peel off dead-end one-ways
while True:
    od=collections.Counter();idg=collections.Counter()
    for a,w,ex in G:
        od[a[0]]+=1;idg[a[-1]]+=1
        if ex[1]:od[a[-1]]+=1;idg[a[0]]+=1
    keep=[g for g in G if (inside(N[g[0][-1]]) and od[g[0][-1]]>0 or max(map(abs,N[g[0][-1]]))>EDGE-60) or g[2][1]]
    if len(keep)==len(G):break
    G=keep
best=comps([(a[0],a[-1]) for a,_,_ in G]);G=[g for g in G if g[0][0] in best]
near=lambda k,s,r:any(math.dist(N[k],N[q])<r for q in s if q in N)
deg=collections.Counter(k for a,_,_ in G for k in(a[0],a[-1]))
road=pack(G,lambda k:int(deg[k]>2 and near(k,sig,16)))
# ---- walking
PW={'footway','pedestrian','path','cycleway'}
pw=[w for w in W if w['tags'].get('highway') in PW and not under(w['tags']) and w['tags'].get('area')!='yes' and w['tags'].get('access') not in('no','private') and w['tags'].get('foot')!='no' and len(w['nodes'])>1]
def badwalk(p,w):
    L=LineString(p)
    if overwater(p,w) or inb(L):return True
    return w['tags'].get('bridge') not in(None,'no') and not dk.buffer(1).covers(L)   # high-level walkways
P=[(a,w,[0]) for a,w in graph(pw,set(),badwalk)]
P=[(a,w,[int(w['tags'].get('footway')=='crossing')]) for a,w,_ in P]
f=collections.defaultdict(list)
for g in P:f[g[0][0]].append(g);f[g[0][-1]].append(g)
seen=set();keep=[]
for s in list(f):
    if s in seen:continue
    st=[s];c=set();L=0;gs={}
    while st:
        q=st.pop()
        if q in c:continue
        c.add(q)
        for g in f[q]:gs[id(g)]=g;st+=[g[0][0],g[0][-1]]
    seen|=c
    if sum(LineString([N[k] for k in g[0]]).length for g in gs.values())>70:keep+=gs.values()
walk=pack(keep,lambda k:0)
json.dump(dict(road=road,walk=walk),open(OUT+'/roads.json','w'),separators=(',',':'))
Ln=lambda g:sum(math.dist((e[-1][i],e[-1][i+1]),(e[-1][i+2],e[-1][i+3]))/1e5 for e in g['e'] for i in range(0,len(e[-1])-2,2))
print('road',len(road['n']),len(road['e']),round(Ln(road),1),'km; signals',sum(n[2] for n in road['n']),'walk',len(walk['n']),len(walk['e']),round(Ln(walk),1),'km')
im=Image.open(OUT+'/mini.png').convert('RGB');from PIL import ImageDraw
if len(sys.argv)>3:
    d=ImageDraw.Draw(im);s=lambda v:(v/100+HALF)*1024/(2*HALF)
    for g,c in((walk,(90,255,140)),(road,(255,80,60))):
        for e in g['e']:d.line([(s(e[-1][i]),s(e[-1][i+1])) for i in range(0,len(e[-1]),2)],fill=c,width=2 if c[0]>200 else 1)
    for n in road['n']:
        if n[2]:d.ellipse([s(n[0])-3,s(n[1])-3,s(n[0])+3,s(n[1])+3],fill=(255,255,0))
    im.save(sys.argv[3])
