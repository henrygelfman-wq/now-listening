"""build_map.py <dir from fetch_map.sh> <public/map>  : real Westminster / South Bank / Trafalgar Square at 1:1.
x = metres east, z = metres south, y = metres up (0 is about mean sea level)."""
import sys,json,math,os,random,collections,numpy as np
from PIL import Image
from scipy import ndimage as nd
from shapely.geometry import *
from shapely.geometry.polygon import orient
from shapely.ops import unary_union,polygonize,linemerge
from shapely.strtree import STRtree
from shapely.prepared import prep
from shapely import make_valid
import shapely, mapbox_earcut as ec
SRC,OUT=sys.argv[1],sys.argv[2];os.makedirs(OUT,exist_ok=True);random.seed(7)
LA,LO,ML,MO=51.504,-.12275,111256.,69440.;HALF=704;CH=128;CELL=8;WATER=-.9
E=json.load(open(SRC+'/raw.json'))['elements'];nodes={};tn=[];ways={};rels={}
for e in E:
    if e['type']=='node':
        nodes[e['id']]=((e['lon']-LO)*MO,-(e['lat']-LA)*ML)
        if e.get('tags'):tn.append((nodes[e['id']],e['tags'],e['id']))
    elif e['type']=='way':
        if e['id'] not in ways or e.get('tags'):ways[e['id']]=e
    elif e['id'] not in rels or e.get('tags'):rels[e['id']]=e
for e in list(ways.values())+list(rels.values()):e.setdefault('tags',{})
BOX=box(-HALF,-HALF,HALF,HALF)
def num(s,d=None):
    try:return float(str(s).split(';')[0].replace('m','').strip())
    except:return d
def wl(i):return [nodes[k] for k in ways[i]['nodes'] if k in nodes]
def polys(g):
    if g.is_empty:return []
    if g.geom_type=='Polygon':return [g]
    return [p for q in getattr(g,'geoms',[]) for p in polys(q)]
def lines(g):
    if g.is_empty:return []
    if g.geom_type in('LineString','LinearRing'):return [g]
    return [p for q in getattr(g,'geoms',[]) for p in lines(q)]
def rpoly(r):
    def ring(role):
        L=[LineString(wl(m['ref'])) for m in r['members'] if m['type']=='way' and m['ref'] in ways and (m['role']==role or(role=='outer' and m['role']=='')) and len(wl(m['ref']))>1]
        return unary_union(list(polygonize(unary_union(L)))) if L else Polygon()
    return make_valid(ring('outer')).difference(make_valid(ring('inner')))
areas=[]
for i,w in ways.items():
    if len(w['nodes'])>3 and w['nodes'][0]==w['nodes'][-1]:
        p=wl(i)
        if len(p)>3 and w['tags']:areas.append((i,w['tags'],make_valid(Polygon(p))))
for i,r in rels.items():
    if r['tags'].get('type')=='multipolygon':
        g=rpoly(r)
        if not g.is_empty:areas.append((i,r['tags'],g))
def under(t):
    l=num(t.get('layer'),0);return t.get('tunnel') in('yes','building_passage') and l<0 or l<0 or t.get('location')=='underground' or t.get('indoor') in('yes','room','area')
# ------------------------------------------------------------ water and heights
river=unary_union([g for i,t,g in areas if t.get('natural')=='water' and g.area>60000 and g.distance(LineString([(100,340),(420,-520)]))<50]).intersection(BOX.buffer(60));print('river',round(river.area))
ponds=unary_union([g for i,t,g in areas if (t.get('natural')=='water' or t.get('amenity')=='fountain') and not under(t)] or [Polygon()]).difference(river)
Z=2**15;fx=lambda x:((LO+x/MO)+180)/360*Z
def fy(z):
    la=np.radians(LA-z/ML);return (1-np.arcsinh(np.tan(la))/math.pi)/2*Z
DEM=np.zeros((768,768))
for a in range(3):
    for b in range(3):
        q=np.asarray(Image.open(f'{SRC}/dem/{16371+a}_{10895+b}.png').convert('RGB')).astype(float);DEM[b*256:b*256+256,a*256:a*256+256]=q[...,0]*256+q[...,1]+q[...,2]/256-32768
GS=4;GN=2*HALF//GS+1;ax=np.arange(GN)*GS-HALF;X,ZZ=np.meshgrid(ax,ax)
T=nd.map_coordinates(DEM,[(fy(ZZ)-10895)*256-.5,(fx(X)-16371)*256-.5],order=1)
from shapely import contains_xy
rm=contains_xy(river.buffer(7),X.ravel(),ZZ.ravel()).reshape(X.shape)
idx=nd.distance_transform_edt(rm,return_indices=True)[1];T=T[idx[0],idx[1]];T=nd.gaussian_filter(nd.median_filter(T,5),1.8)[::2,::2];GS=8;GN=2*HALF//GS+1
def H(x,z):
    u=min(max((x+HALF)/GS,0),GN-1.001);v=min(max((z+HALF)/GS,0),GN-1.001);i,j=int(u),int(v);f,g=u-i,v-j
    return (T[j,i]*(1-f)+T[j,i+1]*f)*(1-g)+(T[j+1,i]*(1-f)+T[j+1,i+1]*f)*g
# ------------------------------------------------------------ bridges you can ride
def axis(P):
    r=P.minimum_rotated_rectangle;c=list(r.exterior.coords);w,i=min((math.dist(c[k],c[k+1]),k) for k in range(4));m=lambda p,q:((p[0]+q[0])/2,(p[1]+q[1])/2)
    return m(c[i],c[i+1]),m(c[(i+2)%4],c[(i+3)%4]),w
wb=rpoly(rels[19306462]);wat=next(g for i,t,g in areas if i==208169532);decks=[]
for nm,P,hump in(('Westminster Bridge',wb,1.1),('Waterloo Bridge',wat,1.6)):
    a,b,w=axis(P);L=math.dist(a,b);ux,uz=(b[0]-a[0])/L,(b[1]-a[1])/L
    # run the deck a little way into each bank so the levels meet
    ext=6;a=(a[0]-ux*ext,a[1]-uz*ext);b=(b[0]+ux*ext,b[1]+uz*ext);D=LineString([a,b]).buffer(w/2,cap_style=2).intersection(BOX)
    if nm[0:4]=='Wate':
        while abs(b[1])>HALF-1:b=(b[0]-ux,b[1]-uz)
    decks.append(dict(name=nm,a=a,b=b,w=round(w,2),ha=round(H(*a),2),hb=round(H(*b),2),hump=hump,poly=D));print(nm,a,b,w,decks[-1]['ha'],decks[-1]['hb'])
DK=unary_union([d['poly'] for d in decks])
# ------------------------------------------------------------ buildings
SKIP={123557148,204068874,150920358,1222903661}
B=[];PARTS=[]
clock=next(g for i,t,g in areas if i==123557148).buffer(2);eye=next(g for i,t,g in areas if i==204068874).buffer(1);nels=next(g for i,t,g in areas if i==150920358).buffer(3)
def norm(t):
    h=num(t.get('height'));l=num(t.get('building:levels'));mh=num(t.get('min_height'),0) or 0;ml=num(t.get('building:min_level'))
    if h is None and l:h=l*3.4+1.2
    if not mh and ml:mh=ml*3.4
    return h,mh
for i,t,g in areas:
    if i in SKIP or not BOX.contains(g.representative_point()):continue
    if any(q.contains(g.representative_point()) for q in(clock,nels)):continue
    if t.get('building:part') not in(None,'no'):
        if not under(t) and not(eye.contains(g.representative_point()) and (num(t.get('height'),0)>20)):PARTS.append((i,t,g))
    elif t.get('building') not in(None,'no') and not under(t) and t.get('building') not in('air_shaft','boat'):B.append((i,t,g))
pt=STRtree([g for _,_,g in PARTS]);OUTB=[];known=[(g.centroid,norm(t)[0]) for _,t,g in B if norm(t)[0]];kt=STRtree([p for p,_ in known])
def guess(g):
    ks=kt.query(g.centroid.buffer(90));v=sorted(known[k][1] for k in ks);m=v[len(v)//2] if v else 16
    return max(4,min(m,26)) if g.area>60 else 4
for i,t,g in B:
    inside=[k for k in pt.query(g) if g.buffer(1).contains(PARTS[k][2].representative_point())];cov=unary_union([PARTS[k][2] for k in inside]).area/g.area if inside else 0
    h,mh=norm(t);own=h is not None;h=h or guess(g)
    if cov>.75:continue
    if cov>.02:g=g.difference(unary_union([PARTS[k][2] for k in inside]).buffer(.05));  # parts stand in for what they cover
    OUTB.append((i,t,g,h,mh))
bt=STRtree([g for _,_,g in B])
for i,t,g in PARTS:
    h,mh=norm(t)
    if h is None:
        ks=[k for k in bt.query(g) if B[k][2].buffer(1).contains(g.representative_point())];h=next((norm(B[k][1])[0] for k in ks if norm(B[k][1])[0]),None) or guess(g);
        rh=num(t.get('roof:height'))
    OUTB.append((i,t,g,h,mh))
ground_b=unary_union([g.buffer(.02) for _,t,g,h,mh in OUTB if mh<2.6 and t.get('building')!='roof' and t.get('building:part')!='roof'])
print('buildings',len(OUTB))
# ------------------------------------------------------------ roads
HW={'primary','primary_link','secondary','tertiary','tertiary_link','residential','unclassified','service'};DEF={'primary':2,'secondary':2,'tertiary':2,'residential':2,'unclassified':2};BUSY=dict(primary=1.,primary_link=.9,secondary=.85,tertiary=.75,tertiary_link=.7,unclassified=.55,residential=.42,service=.22)
R=[];deg=collections.Counter()
for i,w in ways.items():
    t=w['tags'];k=t.get('highway')
    if k in HW and not under(t) and t.get('area')!='yes' and len(w['nodes'])>1 and t.get('access')!='no' and not(t.get('covered')=='yes' and k=='service') and t.get('tunnel') is None:
        if k=='service' and t.get('service') in('parking_aisle','drive-through'):continue
        one=t.get('oneway') in('yes','-1','true');ln=num(t.get('lanes'));wd=num(t.get('width'))
        if k=='service':W=wd or(ln or 1)*3.4+.6
        else:
            n=ln or (1.6 if one else 2) if k!='primary' else ln or 2;W=max(4.2,n*3.25+.6)
        L=LineString(wl(i))
        if not L.intersects(BOX):continue
        R.append(dict(id=i,t=t,k=k,W=min(W,15),one=one,n=int(ln or (1 if one else 2)),L=L,br=t.get('bridge') is not None and L.intersection(DK).length>.5*L.length))
        for q in w['nodes']:deg[q]+=1
        deg[w['nodes'][0]]-=.5;deg[w['nodes'][-1]]-=.5
junction=[nodes[q] for q,c in deg.items() if c>=1.5]
def corr(sel,grow=0):return unary_union([r['L'].buffer(r['W']/2+grow,cap_style=2 if r['k']=='service' else 1,join_style=1) for r in sel] or [Polygon()])
allr=corr(R);allr=allr.buffer(2.6).buffer(-2.6)   # rounded kerb lines at corners
allr=make_valid(allr.difference(ground_b.buffer(.7))).simplify(.12);allr=unary_union([Polygon(p.exterior,[h for h in p.interiors if Polygon(h).area>7]) for p in polys(allr) if p.area>25])
road_g=allr.difference(DK).difference(river);road_d=allr.intersection(DK)
# ------------------------------------------------------------ parks, paths
parks=unary_union([g for i,t,g in areas if (t.get('leisure') in('garden','park') or t.get('landuse') in('grass','flowerbed','cemetery') or t.get('natural') in('wood','grassland')) and not under(t)])
parks=parks.union(ponds)
paths=unary_union([LineString(wl(i)).buffer(1.5 if w['tags'].get('highway')!='pedestrian' else 2.5) for i,w in ways.items() if w['tags'].get('highway') in('footway','path','pedestrian','cycleway','steps') and len(wl(i))>1 and not under(w['tags']) and w['tags'].get('area')!='yes'])
plaza=unary_union([g for i,t,g in areas if t.get('highway')=='pedestrian' and not under(t)])
parks=make_valid(parks.difference(paths).difference(plaza).difference(allr.buffer(1.4)).difference(ground_b).difference(river.buffer(3))).buffer(-.3).buffer(.3).simplify(.15);parks=unary_union([p for p in polys(parks) if p.area>14])
parks=parks.intersection(BOX);print('road',round(allr.area),'park',round(parks.area))
land=BOX.difference(river);pave=land.difference(road_g).difference(parks).difference(DK);deckpave=DK.difference(road_d)
# ------------------------------------------------------------ decals: lines, crossings, cycle lanes
jt=STRtree([Point(p) for p in junction]);cross=[]
rt=STRtree([r['L'] for r in R])
for (p,t,i) in tn:
    if t.get('highway')!='crossing':continue
    P=Point(p);ks=[k for k in rt.query(P.buffer(1)) if R[k]['L'].distance(P)<.6 and R[k]['k']!='service']
    if not ks:continue
    r=R[ks[0]];s=r['L'].project(P);a=r['L'].interpolate(max(0,s-2));b=r['L'].interpolate(min(r['L'].length,s+2));yaw=math.atan2(b.x-a.x,b.y-a.y)
    c=t.get('crossing');m=t.get('crossing:markings');z=1 if m=='zebra' or c in('zebra','uncontrolled','marked') and m in(None,'yes','zebra') else 0
    n=(math.cos(yaw),-math.sin(yaw));q=[LineString([p,(p[0]+n[0]*sg*14,p[1]+n[1]*sg*14)]).intersection(allr) for sg in(1,-1)];lo,hi=[min([l for l in lines(g) if l.distance(P)<.3],key=lambda l:l.distance(P),default=LineString([p,p])).length for g in q]
    if lo+hi<3 or any(math.dist(p,k[0])<5 for k in cross):continue
    cross.append((p,yaw,round(lo,1),round(hi,1),z))
dec=[]    # [kind, width, pts]  kinds: 0 dashed centre, 1 lane dashes, 2 solid cycle green
ct=STRtree([Point(c[0]) for c in cross]);stop=unary_union([Point(p).buffer(9) for p in junction]+[Point(c[0]).buffer(6) for c in cross])
for r in R:
    if r['k'] in('service',) or r['L'].length<8:continue
    k=[]
    if r['one']:
        if r['n']>1:k=[(1,(j-r['n']/2)*r['W']/r['n']) for j in range(1,r['n'])]
    else:k=[(0,0)]
    for kind,o in k:
        l=r['L'] if abs(o)<.01 else r['L'].parallel_offset(abs(o),'left' if o>0 else 'right')
        for q in lines(l.difference(stop).intersection(BOX)):
            if q.length>5:dec.append((kind,.12,q))
cyc=[]
for i,w in ways.items():
    t=w['tags']
    if t.get('highway')=='cycleway' and not under(t) and len(wl(i))>1:
        for q in lines(LineString(wl(i)).intersection(BOX).difference(ground_b)):
            if q.length>4:cyc.append(q)
print('crossings',len(cross),sum(c[4] for c in cross),'lines',len(dec),'cycle',len(cyc))
# ------------------------------------------------------------ masks: r road edge distance, g park distance, b traffic, and a second image with ice
N=2*HALF;xs=np.arange(N)+.5-HALF;MX,MZ=np.meshgrid(xs,xs);SS=4
from PIL import ImageDraw
def ras(g,s=SS,val=255,im=None):
    im=im or Image.new('L',(N*s,N*s));d=ImageDraw.Draw(im)
    for p in polys(g):
        d.polygon([((x+HALF)*s,(z+HALF)*s) for x,z in p.exterior.coords],fill=val)
        for h in p.interiors:d.polygon([((x+HALF)*s,(z+HALF)*s) for x,z in h.coords],fill=0)
    return im
def sdf(g):
    a=np.asarray(ras(g))>127;d=(nd.distance_transform_edt(a)-nd.distance_transform_edt(~a))/SS;return d.reshape(N,SS,N,SS).mean((1,3))
rs=sdf(allr);ps=sdf(parks)
# exact distances close to the kerb, so tyres meet the kerb where the eye sees it
bd=allr.boundary;near=np.argwhere(np.abs(rs)<1.6);pts=shapely.points(xs[near[:,1]],xs[near[:,0]]);bl=[LineString([a,b]) for l in lines(bd) for a,b in zip(l.coords,l.coords[1:])];bt2=STRtree(bl);ii,dd=bt2.query_nearest(pts,return_distance=True,all_matches=False);v=np.empty(len(pts));v[ii[0]]=dd;ins=contains_xy(allr,xs[near[:,1]],xs[near[:,0]]);rs[near[:,0],near[:,1]]=np.where(ins,v,-v)
bz=np.zeros((N,N))
for r in sorted(R,key=lambda r:BUSY[r['k']]):bz=np.maximum(bz,(np.asarray(ras(r['L'].buffer(r['W']/2+2),1))>127)*BUSY[r['k']])
bz=nd.gaussian_filter(bz,2)
nz=lambda x,z,f:.5+.25*(np.sin(x*f+np.sin(z*f*.7)*1.7)+np.sin(z*f*1.3+np.sin(x*f*.6)*2.1))
ice=np.clip((nz(MX,MZ,.21)*nz(MX+91,MZ-37,.33)+(nz(MX,MZ,1.3)-.5)*.12-.735)/.07,0,1)*(ps<-1)*(1-.45*bz);ice=np.maximum(ice,np.asarray(ras(ponds,2).resize((N,N),Image.BOX))/255.);print('ice share',ice[(rs>0)].mean())
enc=lambda d:np.clip(128+d*12,0,255).astype(np.uint8)
Image.fromarray(np.dstack([enc(rs),enc(ps),(bz*255).astype(np.uint8)])).save(OUT+'/mask.png',optimize=True);ii=(ice*200).astype(np.uint8);ii[np.asarray(ras(river,1))>127]=255;Image.fromarray(ii).save(OUT+'/ice.png',optimize=True)
np.round(T*100).astype('<i2').tofile(OUT+'/height.bin')
# ------------------------------------------------------------ chunks
C=collections.defaultdict(lambda:dict(g=[],b=[],k=[],d=[],w=[],p=collections.defaultdict(list)))
key=lambda x,z:(int((x+HALF)//CH),int((z+HALF)//CH));cm=lambda v:int(round(v*100))
def tri(kind,geom,deck=0):
    for p0 in polys(geom):
        x0,z0,x1,z1=p0.bounds
        for i in range(int((x0+HALF)//CELL),int((x1+HALF)//CELL)+1):
            for j in range(int((z0+HALF)//CELL),int((z1+HALF)//CELL)+1):
                b=box(i*CELL-HALF,j*CELL-HALF,(i+1)*CELL-HALF,(j+1)*CELL-HALF)
                if not p0.intersects(b):continue
                for p in polys(shapely.set_precision(p0.intersection(b),.01)):
                    if p.area<.02:continue
                    rings=[list(p.exterior.coords)[:-1]]+[list(h.coords)[:-1] for h in p.interiors];V=np.array([v for r in rings for v in r]);t=ec.triangulate_float64(V,np.cumsum([len(r) for r in rings]).astype(np.uint32))
                    if not len(t):continue
                    out=[]
                    for a in range(0,len(t),3):
                        q=[int(t[a]),int(t[a+1]),int(t[a+2])];A,B_,D=V[q]
                        if (B_[0]-A[0])*(D[1]-A[1])-(B_[1]-A[1])*(D[0]-A[0])>0:q=[q[0],q[2],q[1]]
                        out+=q
                    C[key((i+.5)*CELL-HALF,(j+.5)*CELL-HALF)]['g'].append([kind+deck*10,[cm(v) for q in V for v in q],out])
tri(0,road_g);tri(1,pave);tri(2,parks);tri(1,land.intersection(DK),2);tri(0,road_d,1);tri(1,deckpave,1)
def bycell(geom,step=CELL):
    for l in lines(geom):
        c=list(l.coords)
        for a,b in zip(c,c[1:]):
            L=math.dist(a,b);n=max(1,math.ceil(L/step))
            for i in range(n):yield tuple(a[k]+(b[k]-a[k])*i/n for k in(0,1)),tuple(a[k]+(b[k]-a[k])*(i+1)/n for k in(0,1))
# kerbs: road on the left of each segment
for g,dk in((road_g,0),(road_d,1)):
    pr=prep(g)
    for p in polys(g):
        for l in [p.exterior]+list(p.interiors):
            for a,b in bycell(l,8):
                if a==b:continue
                m=((a[0]+b[0])/2,(a[1]+b[1])/2)
                if max(map(abs,m))>HALF-.2 or (not dk and DK.buffer(.05).distance(Point(m))<.01) or (dk and DK.boundary.distance(Point(m))<.05):continue
                nx,nz=(b[1]-a[1]),-(b[0]-a[0]);L=math.hypot(nx,nz)
                if L<.03:continue
                if not pr.contains(Point(m[0]+nx/L*.05,m[1]+nz/L*.05)):a,b=b,a
                C[key(*m)]['k'].append([cm(a[0]),cm(a[1]),cm(b[0]),cm(b[1]),dk])
# building styles
shopn=[Point(p) for p,t,i in tn if 'shop' in t or t.get('amenity') in('restaurant','cafe','fast_food','bar','pub','bank','pharmacy','theatre')];st=STRtree(shopn)
BG=[(g,h,mh) for _,t,g,h,mh in OUTB];gt=STRtree([g for g,_,_ in BG]);walk=unary_union([allr.buffer(16)]);pw=prep(walk)
STONE=Polygon([(-420,-420),(-95,-420),(40,-250),(-20,420),(-420,420)])
def style(t,g,h):
    m=(t.get('building:material') or t.get('building:facade:material') or '');c=(t.get('building:colour') or '').lower();k=t.get('building')
    if t.get('building')=='roof' or t.get('building:part')=='roof':return 5
    if 'glass' in m:return 3
    if 'brick' in m or c in('brown','darkbrown'):return 1 if (int(g.area)%3) else 0
    if 'concrete' in m or c in('grey','#dddddd','lightgrey','darkgrey','#666666'):return 4
    if m or c:return 2
    if k in('office','commercial','university','hospital') and h>30:return 3 if int(g.area)%2 else 4
    if STONE.contains(g.centroid) or k in('government','church','hotel','public'):return 2
    return [0,0,1,2,2,4][int(g.centroid.x*3+g.centroid.y*7)%6]
gothic=unary_union([rpoly(rels[1567699]),next(g for i,t,g in areas if i==364313092)]).buffer(3)
s0=lambda t:5 if t.get('building')=='roof' or t.get('building:part')=='roof' else 0
for i,t,g,h,mh in OUTB:
    h=min(h,140)
    if t.get('roof:height') and t.get('roof:shape') in('pyramidal','dome','cone','onion','round','gabled','hipped') and num(t['roof:height'],0)<h-mh+.1:rf=round(num(t['roof:height'],0),1)
    else:rf=0
    shape={'pyramidal':1,'cone':1,'dome':2,'onion':2,'hipped':3,'gabled':3,'round':3}.get(t.get('roof:shape'),0) if rf else 0
    for p in polys(g):
        p=p.simplify(.18)
        if p.is_empty or p.area<(1.2 if mh or 'building:part' in t else 5) or h-mh<.4:continue
        p=orient(p,-1.);hs=[H(*q) for q in p.exterior.coords];base=min(hs);ref=WATER+.6 if river.contains(p.representative_point()) else sorted(hs)[len(hs)//2]
        s=6 if gothic.contains(p.representative_point()) and s0(t)!=5 else style(t,p,h);rings=[]
        for r in [p.exterior]+list(p.interiors):
            c=list(r.coords)[:-1];ed=''
            for a,b in zip(c,c[1:]+c[:1]):
                L=math.dist(a,b);m=((a[0]+b[0])/2,(a[1]+b[1])/2);n=(-(b[1]-a[1])/max(L,1e-6),(b[0]-a[0])/max(L,1e-6))
                # outward normal: right-hand side for our winding, checked against the footprint
                o=Point(m[0]+n[0]*.35,m[1]+n[1]*.35)
                if p.contains(o):n=(-n[0],-n[1]);o=Point(m[0]+n[0]*.35,m[1]+n[1]*.35)
                f=0
                if L>.6:
                    for k in gt.query(o):
                        G,hh,mm=BG[k]
                        if hh>=h-.3 and mm<=mh+.3 and G.contains(o) and G.contains(Point(a[0]+(b[0]-a[0])*.12+n[0]*.35,a[1]+(b[1]-a[1])*.12+n[1]*.35)) and G.contains(Point(a[0]+(b[0]-a[0])*.88+n[0]*.35,a[1]+(b[1]-a[1])*.88+n[1]*.35)):f=9;break
                if not f and mh<1 and L>3.4 and s not in(5,) and pw.contains(Point(m[0]+n[0],m[1]+n[1])) :
                    f=1 if len(st.query(o.buffer(22)))and h>6 else 2
                ed+=str(f)
            rings.append([[cm(v) for q in c for v in q],ed])
        c=p.representative_point();C[key(c.x,c.y)]['b'].append([s,cm(ref),cm(h),cm(mh),shape,cm(rf),rings])
# embankment walls: river edge facing land, parapet unless under a bridge or on a pier
for a,b in bycell(river.intersection(BOX).boundary,12):
    m=((a[0]+b[0])/2,(a[1]+b[1])/2)
    if max(map(abs,m))>HALF-.5 or a==b:continue
    L=math.dist(a,b);n=(-(b[1]-a[1])/L,(b[0]-a[0])/L)
    if L<.05:continue
    if not river.contains(Point(m[0]+n[0]*.1,m[1]+n[1]*.1)):a,b=b,a
    C[key(*m)]['w'].append([cm(a[0]),cm(a[1]),cm(b[0]),cm(b[1]),0 if DK.distance(Point(m))<1 else 1])
for kind,w,q in dec:
    c=list(q.coords);m=c[len(c)//2];s=0
    for a,b in bycell(q,4):
        L=math.dist(a,b);k=1 if DK.contains(Point(a)) and DK.contains(Point(b)) else 0
        if L>.05:C[key((a[0]+b[0])/2,(a[1]+b[1])/2)]['d'].append([kind+k*10,cm(a[0]),cm(a[1]),cm(b[0]),cm(b[1]),cm(s)])
        s+=L
for q in cyc:
    s=0
    for a,b in bycell(q,8):
        L=math.dist(a,b);k=1 if DK.contains(Point(a)) and DK.contains(Point(b)) else 0
        if L>.05:C[key((a[0]+b[0])/2,(a[1]+b[1])/2)]['d'].append([2+k*10,cm(a[0]),cm(a[1]),cm(b[0]),cm(b[1]),cm(s)])
        s+=L
# ------------------------------------------------------------ street furniture
bad=prep(unary_union([ground_b.buffer(.3),river.buffer(.4)]));ap=prep(allr);ab=prep(allr.buffer(.35))
def put(k,x,z,*r):
    if abs(x)<HALF-2 and abs(z)<HALF-2:C[key(x,z)]['p'][k].append([cm(x),cm(z)]+[round(v,2) if isinstance(v,float) else v for v in r])
def offroad(x,z,g=.55):
    if not ab.contains(Point(x,z)):return x,z
    b=bd.interpolate(bd.project(Point(x,z)));d=math.dist((x,z),(b.x,b.y)) or 1;s=1 if ap.contains(Point(x,z)) else -1
    return b.x+(b.x-x)/d*g*s,b.y+(b.y-z)/d*g*s
def face(x,z):
    b=bd.interpolate(bd.project(Point(x,z)));return math.atan2(b.x-x,b.y-z)
nt=0;used=[]
for (p,t,i) in tn:
    x,z=p;P=Point(p)
    if t.get('natural')=='tree':
        if bad.contains(P) or ap.contains(P):continue
        put('tree',x,z,num(t.get('height')) or 0);nt+=1
    elif bad.contains(P):continue
    elif t.get('highway')=='street_lamp':x,z=offroad(x,z);put('lamp',x,z,face(x,z));used.append((x,z))
    elif t.get('highway')=='traffic_signals' and allr.distance(P)<1:
        k=[q for q in rt.query(P.buffer(1)) if R[q]['L'].distance(P)<.6]
        if k:
            r=R[k[0]];s=r['L'].project(P);a=r['L'].interpolate(max(0,s-2));b=r['L'].interpolate(min(r['L'].length,s+2));yaw=math.atan2(b.x-a.x,b.y-a.y);nx,nz=math.cos(yaw),-math.sin(yaw)
            q=P
            for d in range(2,28):
                q=Point(x+nx*d/2,z+nz*d/2)
                if not ap.contains(q):break
            if not bad.contains(q):put('signal',q.x+nx*.5,q.y+nz*.5,yaw+math.pi)
    elif t.get('amenity')=='telephone' and t.get('booth')!='no':x,z=offroad(x,z,.9);put('phone',x,z,face(x,z))
    elif t.get('amenity')=='post_box':x,z=offroad(x,z,.7);put('post',x,z,face(x,z))
    elif t.get('amenity')=='bench':
        x,z=offroad(x,z,1.);put('bench',x,z,math.radians(180-(num(t.get('direction')) or math.degrees(face(x,z)))) if num(t.get('direction')) is not None else face(x,z))
    elif t.get('amenity')=='waste_basket':x,z=offroad(x,z,.6);put('bin',x,z)
    elif t.get('amenity')=='bicycle_parking':x,z=offroad(x,z,1.);put('rack',x,z,face(x,z))
    elif t.get('highway')=='bus_stop':x,z=offroad(x,z,.7);put('stop',x,z,face(x,z))
for l in lines(bd):
    s=9.;L=l.length;k=0
    while s<L and L>30:
        p=l.interpolate(s);q=l.interpolate(min(L,s+.3));n=(-(q.y-p.y)/.3,(q.x-p.x)/.3);k+=1
        for sg in(1,-1):
            x,z=p.x+n[0]*.6*sg,p.y+n[1]*.6*sg
            if not ab.contains(Point(x,z)):break
        s+=27
        if ab.contains(Point(x,z)) or bad.contains(Point(x,z)) or any(abs(u-x)+abs(v-z)<17 for u,v in used):continue
        put('lamp',x,z,face(x,z));used.append((x,z))
        if k%3==0:
            p=l.interpolate(min(L,s-20));x2,z2=offroad(p.x,p.y,.8)
            if not bad.contains(Point(x2,z2)):put('bin',x2,z2)
for p,yaw,lo,hi,z in cross:put('cross',p[0],p[1],yaw,lo,hi,z)
# parked cars and buses, on the left like everyone should
blk=prep(unary_union([Point(p).buffer(8) for p in junction]+[Point(c[0]).buffer(7) for c in cross]+[DK]));cars=[];nc=0
KIND=['Hatch','Saloon','Estate','SUV','Micro','Hatch','Cab','Van']
for r in sorted(R,key=lambda r:r['id']):
    if r['k'] not in('residential','unclassified','service','tertiary') or r['W']<4 or r['L'].length<16:continue
    s=6.
    while s<r['L'].length-5:
        s+=5.6+random.random()*3
        if random.random()<.45 or s>r['L'].length-4:continue
        a=r['L'].interpolate(s-1);b=r['L'].interpolate(s+1);yaw=math.atan2(b.x-a.x,b.y-a.y);n=(math.cos(yaw),-math.sin(yaw));sg=1 if (r['one'] or random.random()<.6) else -1
        x=(a.x+b.x)/2;z=(a.y+b.y)/2;ok=False
        for d in range(4,40):
            q=(x+n[0]*sg*d*.2,z+n[1]*sg*d*.2)
            if not ap.contains(Point(q)):ok=True;break
        if not ok or d*.2<1.9:continue
        x,z=q[0]-n[0]*sg*1.05,q[1]-n[1]*sg*1.05;P=Point(x,z)
        if blk.contains(P) or bad.contains(P.buffer(1.4)) or any(math.dist((x,z),c)<5.4 for c in cars):continue
        cars.append((x,z));put('car',x,z,yaw+(math.pi if sg<0 else 0)+(random.random()-.5)*.06,KIND[random.randrange(8)],random.randrange(100));nc+=1
nb=0;buses=[]
for (p,t,i) in tn:
    if t.get('highway')!='bus_stop' or nb>=22:continue
    ks=[k for k in rt.query(Point(p).buffer(16)) if R[k]['k'] in('primary','secondary','tertiary')]
    if not ks:continue
    r=min((R[k] for k in ks),key=lambda r:r['L'].distance(Point(p)));s=r['L'].project(Point(p));a=r['L'].interpolate(max(0,s-3));b=r['L'].interpolate(min(r['L'].length,s+3))
    if a.distance(b)<3:continue
    yaw=math.atan2(b.x-a.x,b.y-a.y);n=(math.cos(yaw),-math.sin(yaw));c=r['L'].interpolate(s);sg=1 if (p[0]-c.x)*n[0]+(p[1]-c.y)*n[1]>0 else -1;d=0
    while ap.contains(Point(c.x+n[0]*sg*d,c.y+n[1]*sg*d)) and d<16:d+=.2
    x,z=c.x+n[0]*sg*(d-1.5),c.y+n[1]*sg*(d-1.5);yaw+=0 if sg>0 or r['one'] else math.pi
    u=(math.sin(yaw),math.cos(yaw))
    if d<2.6 or any(math.dist((x,z),q)<45 for q in buses) or not all(ap.contains(Point(x+u[0]*k,z+u[1]*k)) for k in(-5,5)):continue
    buses.append((x,z));put('bus',x,z,yaw,random.randrange(100));nb+=1
# railings and garden walls
fb=allr.buffer(.4).union(DK.buffer(3));nf=0
for i,w in ways.items():
    b=w['tags'].get('barrier')
    if b not in('fence','wall','hedge') or under(w['tags']) or len(wl(i))<2:continue
    for q in lines(LineString(wl(i)).intersection(BOX).difference(fb).difference(ground_b.buffer(.3)).difference(river.buffer(.6)).simplify(.1)):
        for a,c in bycell(q,8):
            if math.dist(a,c)>.4:C[key((a[0]+c[0])/2,(a[1]+c[1])/2)]['p']['fence'].append([cm(a[0]),cm(a[1]),cm(c[0]),cm(c[1]),{'fence':0,'wall':1,'hedge':2}[b]]);nf+=1
# named streets, for the sign on screen and for traffic later
names=[];nm={};SKN=lambda t:t.get('name')
for r in R:
    n=SKN(r['t'])
    if not n:continue
    if n not in nm:nm[n]=len(names);names.append(n)
    for a,b in bycell(r['L'].intersection(BOX).simplify(.4),40):C[key((a[0]+b[0])/2,(a[1]+b[1])/2)].setdefault('r',[]).append([nm[n],cm(a[0]),cm(a[1]),cm(b[0]),cm(b[1]),cm(r['W']),int(r['one'])])
for i,t,g in areas:   # squares and gardens people know by name
    pass
print('trees',nt,'lamps',len(used),'cars',nc,'buses',nb,'fences',nf,'names',len(names))
tot=0;ks=[]
for (i,j),c in sorted(C.items()):
    if not(0<=i<2*HALF//CH and 0<=j<2*HALF//CH):continue
    s=json.dumps(c,separators=(',',':'));tot+=len(s);open(f'{OUT}/{i}_{j}.json','w').write(s);ks.append([i,j])
json.dump(dict(half=HALF,chunk=CH,grid=GS,water=WATER,names=names,chunks=ks,decks=[{k:v for k,v in d.items() if k!='poly'} for d in decks],credit='© OpenStreetMap contributors',date=json.load(open(SRC+'/raw.json'))['osm3s']['timestamp_osm_base'][:10]),open(OUT+'/index.json','w'),separators=(',',':'),ensure_ascii=False)
print('chunks',len(ks),'json MB',round(tot/1e6,2))
# ------------------------------------------------------------ minimap
s=2;im=Image.new('RGB',(N*s,N*s),(28,38,50));d=ImageDraw.Draw(im)
def fill(g,c):
    m=ras(g,s);im.paste(c,mask=m)
fill(river,(38,74,104));fill(parks,(44,72,58));fill(unary_union([g for g,_,mh in BG if mh<4]),(62,74,90));fill(DK,(28,38,50));fill(allr,(176,190,206));im.resize((1024,1024),Image.LANCZOS).quantize(48).save(OUT+'/mini.png',optimize=True)
