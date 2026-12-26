"""Londoners for the crowd, tailored from Microsoft Rocketbox avatars (MIT).
usage: build_people.py <rocketbox clone> <work dir> char NAME [NAME...] | clips | pack <public/models>
Each gets an original winter coat (puffer or long), beanie, scarf and gloves as optional parts, two levels of detail and one texture."""
import sys,os,json,math,struct,glob
import numpy as np
RB,WORK,CMD=sys.argv[1:4]
WHO='Female_Adult_01 Female_Adult_04 Female_Adult_05 Female_Adult_06 Female_Adult_07 Female_Adult_09 Female_Adult_14 Male_Adult_02 Male_Adult_03 Male_Adult_04 Male_Adult_05 Male_Adult_07 Male_Adult_10 Male_Adult_12 Male_Adult_17 Male_Adult_18 Male_Adult_20 Business_Female_01 Business_Male_02 Construction_Male_08 Delivery_Male_01 Police_Male_03 Police_Female_01 Security_Female_01'.split()
CORE=['Pelvis','Spine','Spine1','Spine2','Neck','Head']+[s+b for s in('L ','R ') for b in('Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0')]
FING=[s+'Finger'+k for s in('L ','R ') for k in('0','01','02','1','11','12','2','21','22','3','31','32','4','41','42')]
SKIN=CORE+['L Finger0','L Finger1','L Finger11','R Finger0','R Finger1','R Finger11']   # what the GPU skins with
def rep(n):
    """any Rocketbox bone -> one of SKIN"""
    n=n.replace('Bip01 ','')
    if n in SKIN:return n
    if 'Finger' in n:
        s,k=n[:2],n.split('Finger')[1]
        return s+('Finger0' if k[0]=='0' else 'Finger1' if len(k)==1 else 'Finger11')
    if n.endswith('Toe0Nub') or 'Toe' in n:return n[:2]+'Toe0'
    if 'Twist' in n or 'twist' in n:return n[:2]+('Forearm' if 'Fore' in n else 'UpperArm')
    return 'Head'
if CMD=='char':
    import bpy,bmesh
    from mathutils import Vector
    from mathutils.kdtree import KDTree
    from PIL import Image
    def build(who):
        AV=glob.glob(f'{RB}/Assets/Avatars/*/{who}')[0];hat=who in('Construction_Male_08','Police_Male_03','Police_Female_01','Security_Female_01','Delivery_Male_01','Female_Adult_06','Male_Adult_18')
        bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.wm.fbx_import(filepath=f'{AV}/Export/{who}.fbx')
        arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');body=max((o for o in bpy.data.objects if o.type=='MESH'),key=lambda o:len(o.data.polygons))
        MW=body.matrix_world.copy();BN={b.name.replace('Bip01 ',''):arm.matrix_world@b.head_local for b in arm.data.bones}
        gi={g.index:SKIN.index(rep(g.name)) for g in body.vertex_groups};mats=[m.name.lower() if m else '' for m in body.data.materials]
        tx=lambda s:next((f for f in glob.glob(AV+'/Textures/*.tga') if s in f),None)
        # texture: body on the left, head on the right, hair cards in the corner of nothing in particular
        S=640;im=Image.new('RGB',(S*2,S));im.paste(Image.open(tx('body_color')).convert('RGB').resize((S,S),Image.LANCZOS),(0,0));im.paste(Image.open(tx('head_color')).convert('RGB').resize((S,S),Image.LANCZOS),(S,0));op=tx('opacity_color')
        im.save(f'{WORK}/{who}.webp',quality=80,method=6)
        if op:Image.open(op).convert('RGBA').resize((256,256),Image.LANCZOS).save(f'{WORK}/{who}_h.webp',quality=80,method=6)
        slot=[2 if 'opac' in m else 1 if 'head' in m else 0 for m in mats]
        bm=bmesh.new();bm.from_mesh(body.data);bm.transform(MW);uvl=bm.loops.layers.uv.active;dl=bm.verts.layers.deform.active
        def wt(v):
            d={}
            for i,w in v[dl].items():d[gi[i]]=d.get(gi[i],0)+w
            s=sum(d.values()) or 1;return {k:w/s for k,w in sorted(d.items(),key=lambda q:-q[1])[:4]}
        H=BN['Head'];hip=(BN['L Thigh'].z+BN['R Thigh'].z)/2;HEM=hip+.02;K=lambda *n:{SKIN.index(q) for q in n};TOR=K('Pelvis','Spine','Spine1','Spine2','L Clavicle','R Clavicle','L UpperArm','R UpperArm','L Forearm','R Forearm');ARM={s:K(s+' UpperArm',s+' Forearm') for s in 'LR'};HAND=K('L Hand','R Hand',*[n for n in SKIN if 'Finger' in n])
        W={v:wt(v) for v in bm.verts};tot=lambda v,S_:sum(w for k,w in W[v].items() if k in S_)
        cut={s:(BN[s+' Hand']-(BN[s+' Hand']-BN[s+' Forearm']).normalized()*.03,(BN[s+' Hand']-BN[s+' Forearm']).normalized()) for s in 'LR'}
        def covered(c,pad=0):
            if c.z<HEM+pad:return False
            for s,g in(('L',1),('R',-1)):
                p,d=cut[s]
                if g*c.x>.2 and (c-p).dot(d)>-pad:return False
            return True
        neck=BN['Neck'].z+.035
        out=[]    # (verts [co,no,uv,weights,part,shade], tris)
        # -- body, with a flag on whatever a coat would hide and on bare hands
        def dump(bmx,part,ratio=None):
            V=[];ix={};F=[]
            bmesh.ops.triangulate(bmx,faces=[f for f in bmx.faces if len(f.verts)>3]);bmx.normal_update();u=bmx.loops.layers.uv.active
            for f in bmx.faces:
                t=[]
                for l in f.loops:
                    p,sh=part(f,l.vert);uv=l[u].uv if u else (0,0);sl=slot[f.material_index] if part is bpart else 0
                    uu=(uv[0]%1.00001)*.5+(.5 if sl==1 else 0) if sl<2 else uv[0]%1.00001;key=(l.vert.index,round(uu,4),round(uv[1],4),p)
                    if key not in ix:ix[key]=len(V);V.append((l.vert.co.copy(),l.vert.normal.copy(),(uu,1-(uv[1]%1.00001)),W2[l.vert.index],p,sh))
                    t.append(ix[key])
                F.append(t)
            return V,F
        t2=lambda v,S_:sum(w for k,w in W2[v.index].items() if k in S_)
        def bpart(f,v):
            if slot[f.material_index]==2:return 8,1
            c=f.calc_center_median()
            if sum(t2(q,HAND) for q in f.verts)>1.6:return 7,1
            if sum(t2(q,TOR) for q in f.verts)>2.2 and covered(c,.045) and c.z<neck-.02:return 1,1
            return 0,1
        def lods(src,part,ratios):
            """decimated copies, weights carried over from the nearest original vertex"""
            nonlocal W2;R=[]
            kd=KDTree(len(src.verts));src.verts.index_update()
            for v in src.verts:kd.insert(v.co,v.index)
            kd.balance()
            for r in ratios:
                me=bpy.data.meshes.new('t');src.to_mesh(me);o=bpy.data.objects.new('t',me);bpy.context.collection.objects.link(o)
                if r<1:
                    m=o.modifiers.new('d','DECIMATE');m.ratio=r;m.use_collapse_triangulate=True
                e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());b=bmesh.new();b.from_mesh(e.to_mesh());b.verts.index_update();W2=[WS[kd.find(v.co)[1]] for v in b.verts];R.append(dump(b,part));b.free();bpy.data.objects.remove(o)
            return R
        W2=None;WS=[W[v] for v in bm.verts];nt=sum(len(f.verts)-2 for f in bm.faces);parts=[lods(bm,bpart,(min(1,4300/nt),min(1,1050/nt)))]
        # -- coat: the clothed surface, evened out and puffed up
        def coat(hem,grow,amp):
            c=bm.copy();cu=c.loops.layers.uv.active;cd=c.verts.layers.deform.active;cw=lambda v,S_:sum(w for i,w in v[cd].items() if gi[i] in S_)
            bmesh.ops.delete(c,geom=[f for f in c.faces if slot[f.material_index] or sum(cw(v,TOR) for v in f.verts)<1.9],context='FACES');bmesh.ops.remove_doubles(c,verts=c.verts,dist=.004)
            bmesh.ops.bisect_plane(c,geom=c.verts[:]+c.edges[:]+c.faces[:],plane_co=(0,0,hem),plane_no=(0,0,-1),clear_outer=True)
            bmesh.ops.bisect_plane(c,geom=c.verts[:]+c.edges[:]+c.faces[:],plane_co=(0,0,neck),plane_no=(0,0,1),clear_outer=True)
            for s,g in(('L',1),('R',-1)):
                p,d=cut[s];F=[f for f in c.faces if g*f.calc_center_median().x>.3];bmesh.ops.bisect_plane(c,geom=list({v for f in F for v in f.verts})+list({e for f in F for e in f.edges})+F,plane_co=p,plane_no=d,clear_outer=True)
            # largest shell only: no belts, badges or pockets left floating
            seen=set();best=[]
            for f in c.faces:
                if f in seen:continue
                st=[f];g=[]
                while st:
                    q=st.pop()
                    if q in seen:continue
                    seen.add(q);g.append(q);st+=[k for e in q.edges for k in e.link_faces if k not in seen]
                if len(g)>len(best):best=g
            bs=set(best);bmesh.ops.delete(c,geom=[f for f in c.faces if f not in bs],context='FACES')
            for _ in range(4):
                L=[e for e in c.edges if e.calc_length()>.06]
                if not L:break
                bmesh.ops.subdivide_edges(c,edges=L,cuts=1);bmesh.ops.triangulate(c,faces=[f for f in c.faces if len(f.verts)>3])
            B={v for e in c.edges if e.is_boundary for v in e.verts}
            for _ in range(9):bmesh.ops.smooth_vert(c,verts=[v for v in c.verts if v not in B],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
            c.normal_update();sh={}
            for v,p,n in [(v,v.co.copy(),v.normal.copy()) for v in c.verts]:
                a=min(1,cw(v,ARM['L']|ARM['R']));q=abs(math.sin(math.pi*(p.z-hem)/.085))**.6 if a<.5 else abs(math.sin(math.pi*(p-BN['L UpperArm' if p.x>0 else 'R UpperArm']).length/.085))**.6
                belly=max(0,1-abs(p.z-hem-.12)/.2)*.014*(1-a);v.co=p+n*(grow+belly+amp*q);sh[v]=.62+.38*q if amp>.01 else 1
            def loops():
                ed={e for e in c.edges if e.is_boundary};o=[]
                while ed:
                    st=[ed.pop()];vs=set(st[0].verts);go=True
                    while go:
                        go=False
                        for e in list(ed):
                            if e.verts[0] in vs or e.verts[1] in vs:vs|=set(e.verts);st.append(e);ed.discard(e);go=True
                    o.append(st)
                return o
            def ext(E_,fn,s):
                src=list({v for e in E_ for v in e.verts});r=bmesh.ops.extrude_edge_only(c,edges=E_)['geom'];nv=[g for g in r if isinstance(g,bmesh.types.BMVert)]
                for v in nv:v.co=fn(v.co.copy());sh[v]=s
                ns=set(nv);return [g for g in r if isinstance(g,bmesh.types.BMEdge) and g.verts[0] in ns and g.verts[1] in ns]
            for lp in loops():
                if len(lp)<7:continue
                m=sum((v.co for e in lp for v in e.verts),Vector())/(2*len(lp))
                if m.z>neck-.12 and abs(m.x)<.1:
                    o=lambda p,r,z:Vector((m.x+(p.x-m.x)*r,m.y+(p.y-m.y)*r,p.z+z));e=ext(lp,lambda p:o(p,1.0,.03),1);e=ext(e,lambda p:o(p,.98,.03),1);ext(e,lambda p:o(p,.84,-.03),.4)
                elif abs(m.x)>.25:d=cut['L' if m.x>0 else 'R'][1];e=ext(lp,lambda p:m+(p-m)*.9+d*.012,.8);ext(e,lambda p:m+(p-m)*.6-d*.01,.3)
                else:e=ext(lp,lambda p:Vector((p.x*.97,m.y+(p.y-m.y)*.97,p.z-.02)),.8);ext(e,lambda p:Vector((p.x*.85,m.y+(p.y-m.y)*.85,p.z+.02)),.3)
            bmesh.ops.triangulate(c,faces=[f for f in c.faces if len(f.verts)>3]);bmesh.ops.recalc_face_normals(c,faces=c.faces)
            if sum(f.normal.dot(f.calc_center_median()-Vector((0,0,hem+.25))) for f in c.faces)<0:bmesh.ops.reverse_faces(c,faces=c.faces)
            # normals point outwards; shade goes in the uv's place
            for v in c.verts:
                if v not in sh:sh[v]=1
            for f in c.faces:
                f.material_index=0
                for l in f.loops:l[cu].uv=(l.vert.co.x,l.vert.co.z)
            return c,sh,lambda v:{k:w for k,w in wd(v,cd).items()}
        def wd(v,cd):
            d={}
            for i,w in v[cd].items():d[gi[i]]=d.get(gi[i],0)+w
            s=sum(d.values()) or 1;return {k:w/s for k,w in sorted(d.items(),key=lambda q:-q[1])[:4]}
        def add(c,sh,wf,part,targets):
            nonlocal WS;c.verts.index_update();WS=[wf(v) for v in c.verts];kd=KDTree(len(c.verts));SH=[sh[v] for v in c.verts]
            for v in c.verts:kd.insert(v.co,v.index)
            kd.balance();n=len(c.faces);parts.append(lods(c,lambda f,v:(part,SH[kd.find(v.co)[1]]),[min(1,t/n) for t in targets]));c.free()
        c,sh,wf=coat(HEM-.03,.014,.020);add(c,sh,wf,2,(1500,300))
        # -- long-coat skirt, from the waist to the knee
        def tube(rows,seg,wfn):
            b=bmesh.new();b.loops.layers.uv.new('u');V=[];sh={}
            for r in rows:
                V.append([b.verts.new(r(2*math.pi*i/seg)) for i in range(seg)])
            for j in range(len(V)-1):
                for i in range(seg):b.faces.new((V[j][i],V[j][(i+1)%seg],V[j+1][(i+1)%seg],V[j+1][i]))
            bmesh.ops.recalc_face_normals(b,faces=b.faces)
            for v in b.verts:sh[v]=1
            return b,sh,wfn
        P=[(v.co,W[v]) for v in bm.verts]
        def girth(z,S_,pad,hx=.0):
            q=next(q for d in(.05,.08,.12,.2) for q in [[p for p,w in P if abs(p.z-z)<d and sum(w.get(k,0) for k in S_)>.5]] if len(q)>5);cy=(min(p.y for p in q)+max(p.y for p in q))/2;return max(abs(p.x) for p in q)+pad,(max(p.y for p in q)-min(p.y for p in q))/2+pad,cy
        LEG=K('Pelvis','L Thigh','R Thigh','L Calf','R Calf','Spine');knee=BN['L Calf'].z;rows=[];px=py=0
        for t in(0,.18,.45,.75,1):
            z=HEM+.05-(HEM+.05-(knee+.02))*t;gx,gy,cy=girth(z,LEG,.030+.022*t);px=max(px*1.02,gx);py=max(py*1.02,gy);rx,ry=px,py;rows.append(lambda a,z=z,rx=rx,ry=ry,cy=cy:Vector((math.sin(a)*rx,cy-math.cos(a)*ry,z)))
        def skw(v):
            t=min(1,max(0,(HEM+.03-v.co.z)/.25))*.8;s=min(1,max(0,.5+v.co.x/.16));return {SKIN.index('Pelvis'):1-t,SKIN.index('L Thigh'):t*s,SKIN.index('R Thigh'):t*(1-s)}
        b,sh,wf=tube(rows,20,skw);add(b,sh,wf,3,(160,64))
        # -- beanie, fitted over whatever hair there is
        HD=K('Head');eye=max((l.y for n,l in BN.items() if 'Eye' in n),default=None);ez=next((l.z for n,l in BN.items() if n.endswith('Eye')),H.z+.09);hv=[p for p,w in P if w.get(SKIN.index('Head'),0)>.6 and p.z>ez+.01];ztop=max(p.z for p in hv);cy=(min(p.y for p in hv)+max(p.y for p in hv))/2
        if not hat:
            brow=ez+.052;hw=min(.115,max(abs(p.x) for p in hv))+.006;front=min(p.y for p in hv if p.z<ez+.09);bk=min(max(p.y for p in hv),cy+.125);ry=(bk-front)/2+.007;cy=(bk+front)/2;hh=max(.128,min(ztop,brow+.135)-brow+.022);rows=[]
            for z,r in((-.006,1.0),(.0,1.035),(.036,1.045),(.042,1.0),(.35,.985),(.6,.90),(.8,.72),(.93,.45),(1.0,.16),(1.005,.01)):
                zz=brow+(z if z<.1 else .04+(hh-.04)*z);rows.append(lambda a,zz=zz,r=r:Vector((math.sin(a)*hw*r,cy-math.cos(a)*ry*r+(.0),zz+(-.022*(1-math.cos(a))/2 if zz<brow+.05 else 0))))
            b,sh,wf=tube(rows,18,lambda v:{SKIN.index('Head'):1});add(b,sh,wf,4,(300,80))
        # -- scarf: two untidy loops and a tail
        nk=BN['Neck'];rx,ry,cy=.0,.0,0
        nq=next(q for d in(.03,.05,.08) for q in [[p for p,w in P if abs(p.z-(nk.z+.045))<d and abs(p.x)<.1]] if len(q)>5);rx=max(abs(p.x) for p in nq);cy=(min(p.y for p in nq)+max(p.y for p in nq))/2;ry=(max(p.y for p in nq)-min(p.y for p in nq))/2;b=bmesh.new();b.loops.layers.uv.new('u');sh={};seg=20;m=6
        for k in range(2):
            R_=[]
            for i in range(seg):
                a=2*math.pi*i/seg;c0=Vector((math.sin(a)*(rx+.030+.008*k),cy-math.cos(a)*(ry+.032+.010*k),nk.z+.018+.036*(1-k)+.012*math.sin(a*2+k*2)-.022*math.cos(a)*(1+.3*k)));n=Vector((math.sin(a),-math.cos(a),0)).normalized();R_.append([b.verts.new(c0+n*math.cos(q*2*math.pi/m)*.024+Vector((0,0,1))*math.sin(q*2*math.pi/m)*.030) for q in range(m)])
            for i in range(seg):
                for q in range(m):b.faces.new((R_[i][q],R_[i][(q+1)%m],R_[(i+1)%seg][(q+1)%m],R_[(i+1)%seg][q]))
        chest=min(p.y for p,w in P if abs(p.z-(nk.z-.17))<.09 and abs(p.x)<.12);T0=[(.035,cy-ry-.05,nk.z+.02),(.045,chest-.052,nk.z-.09),(.05,chest-.052,nk.z-.20),(.05,chest-.050,nk.z-.31)];G=[]
        for x,y,z in T0:G.append([b.verts.new((x+dx,y+dy,z)) for dx,dy in((-.036,0),(0,-.012),(.036,0),(0,.012))])
        for i in range(3):
            for q in range(4):b.faces.new((G[i][q],G[i][(q+1)%4],G[i+1][(q+1)%4],G[i+1][q]))
        b.faces.new(G[3]);bmesh.ops.recalc_face_normals(b,faces=b.faces)
        for v in b.verts:sh[v]=1
        add(b,sh,lambda v:{SKIN.index('Neck'):.5,SKIN.index('Spine2'):.5} if v.co.z>nk.z-.03 else {SKIN.index('Spine2'):1},5,(420,90))
        # -- write: y up, facing +z, like the game
        G2=lambda p:(p.x,p.z,-p.y);meta=dict(name=who,hat=hat,hair=bool(op),height=max(v.co.z for v in bm.verts),lods=[]);blob=b''
        for L in(0,1):
            V=[];I=[]
            for pr in parts:
                if L>=len(pr):continue
                v,f=pr[L];o=len(V);V+=v;I+=[[a+o for a in t] for t in f]
            I.sort(key=lambda t:V[t[0]][4]==8);hs=next((k for k,t in enumerate(I) if V[t[0]][4]==8),len(I));n=len(V);pos=np.array([G2(v[0]) for v in V]);nor=np.array([G2(v[1]) for v in V]);uv=np.array([v[2] for v in V]);J=np.zeros((n,4),np.uint8);WW=np.zeros((n,4))
            for i,v in enumerate(V):
                for k,(j,w) in enumerate(list(v[3].items())[:4]):J[i,k]=j;WW[i,k]=w
            WW/=WW.sum(1,keepdims=True)+1e-9;q=np.floor(WW*255+.5);q[:,0]+=255-q.sum(1)
            assert n<65536;ch=[(pos*1000).round().astype('<i2'),(nor*127).round().astype('i1'),J,np.clip(q,0,255).astype('u1'),(np.clip(uv,0,1)*65535).round().astype('<u2'),np.array([v[4] for v in V],'u1'),np.array([int(v[5]*255) for v in V],'u1'),np.array(I,'<u2')];of=[]
            for a in ch:
                while len(blob)%4:blob+=b'\0'
                of.append(len(blob));blob+=a.tobytes()
            meta['lods'].append(dict(n=n,tris=len(I),hair=hs,of=of))
        open(f'{WORK}/{who}.geo','wb').write(blob);json.dump(meta,open(f'{WORK}/{who}.json','w'));print(who,'src',nt,'lods',[(l['n'],l['tris']) for l in meta['lods']],'kB',len(blob)//1024,flush=True)
        # skeleton, through the glTF exporter so its axes match the clips
        for o in list(bpy.data.objects):
            if o.type=='EMPTY' or(o.type=='MESH' and o is not body):bpy.data.objects.remove(o)
        bpy.ops.export_scene.gltf(filepath=f'{WORK}/{who}.glb',export_format='GLB',export_yup=True,export_skins=True,export_animations=False,export_materials='NONE',export_texcoords=False,export_normals=False)
    for w in sys.argv[4:]:build(w)
def glb(f):
    b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];return json.loads(b[20:20+n]),b[28+n:]
CL={'idle':('static/m_idle_breathe_01',2.4),'walk':('xy/m_walk_neutral_01',0),'walkf':('xy/f_walk_neutral_01',0),'brisk':('xy/m_walk_fast_01',0),'cool':('xy/m_walk_cool_01',0),'run':('xy/m_run_neutral_01',0),'runf':('xy/f_run_neutral_01',0),'sprint':('xy/m_run_fast_01',0),'panic':('xy/m_run_funny_02',0),'drunk':('xy/m_walk_drunk',0),'rant':('static/f_gestic_talk_angry_01',4.5),'angry':('static/m_idle_angry_01',3),'film':('static/m_cell_phone_textmessage',4),'cower':('static/m_crouch_idle',2.5),'cheer':('static/m_cheer_01',3),'laugh':('static/m_gestic_laugh_loud',3),'sway':('static/m_idle_drunk_01',3),'sit':('static/m_sit_chair_idle_neutral_01',1.5),'chat':('static/m_gestic_talk_excited_01',4)}
if CMD=='clips':
    import bpy
    for name in sys.argv[4:] or CL:
        f,_=CL[name];bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.wm.fbx_import(filepath=f'{RB}/Assets/Animations/all_animations_max_motextr_{f}.max.fbx');a=next(o for o in bpy.data.objects if o.type=='ARMATURE')
        for o in list(bpy.data.objects):
            if o is not a:bpy.data.objects.remove(o)
        fr=a.animation_data.action.frame_range;bpy.context.scene.render.fps=30;bpy.context.scene.frame_start=int(fr[0]);bpy.context.scene.frame_end=int(fr[1])
        bpy.ops.export_scene.gltf(filepath=f'{WORK}/clip_{name}.glb',export_format='GLB',export_yup=True,export_skins=True,export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_force_sampling=True,export_optimize_animation_size=False);print(name,tuple(fr),flush=True)
if CMD=='pack':
    OUT=sys.argv[4];ALL=CORE+FING;out=b'';head=dict(skin=SKIN,bones=ALL,people=[],clips={})
    def put(b):
        global out
        while len(out)%4:out+=b'\0'
        o=len(out);out+=b;return o
    import shutil;os.makedirs(OUT+'/people',exist_ok=True)
    for who in WHO:
        if not os.path.exists(f'{WORK}/{who}.json'):print('missing',who);continue
        m=json.load(open(f'{WORK}/{who}.json'));j,_=glb(f'{WORK}/{who}.glb');nd=j['nodes'];par={c:i for i,n in enumerate(nd) for c in n.get('children',[])};by={n.get('name','').replace('Bip01 ',''):i for i,n in enumerate(nd)}
        root=by['Bip01'];up=[];k=root
        while k is not None:up.append(k);k=par.get(k)
        TRS=lambda n:[n.get('translation',[0,0,0]),n.get('rotation',[0,0,0,1]),n.get('scale',[1,1,1])]
        assert len(up)<=2 or all(TRS(nd[u])==[[0,0,0],[0,0,0,1],[1,1,1]] for u in up[1:]),[nd[u] for u in up]
        m['root']=TRS(nd[root]);bn=[]
        for b in ALL:
            n=nd[by[b]];p=nd[par[by[b]]].get('name','').replace('Bip01 ','');bn.append([ALL.index(p) if p in ALL else -1,*[round(v,4) for v in n.get('translation',[0,0,0])],*[round(v,5) for v in n.get('rotation',[0,0,0,1])]])
        m['bones']=bn;m['at']=put(open(f'{WORK}/{who}.geo','rb').read());head['people'].append(m);shutil.copy(f'{WORK}/{who}.webp',f'{OUT}/people/{who}.webp')
        if m['hair']:shutil.copy(f'{WORK}/{who}_h.webp',f'{OUT}/people/{who}_h.webp')
    CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5126:'<f4'}
    for name,(f,sec) in CL.items():
        j,b=glb(f'{WORK}/clip_{name}.glb');an=j['animations'][0]
        def acc(i,c):
            a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];return np.frombuffer(b,CT[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c).astype(float)
        ch={};T=0
        for c in an['channels']:
            n=j['nodes'][c['target']['node']].get('name','').replace('Bip01 ','');s=an['samplers'][c['sampler']];pth=c['target']['path']
            if (pth=='rotation' and n in SKIN) or(pth=='translation' and n in('Pelvis','Bip01')):ch[(n,pth)]=(acc(s['input'],1)[:,0],acc(s['output'],4 if pth=='rotation' else 3));T=max(T,ch[(n,pth)][0][-1])
        full=T;T=min(T,sec) if sec else T;n=max(2,int(round(T*20)));loop=not sec;ts=np.arange(n)*(T/(n if loop else n-1));P=ch[('Pelvis','translation')];pel=np.stack([np.interp(ts,P[0],P[1][:,k]) for k in range(3)],1)
        r=ch.get(('Bip01','translation'));t0=P[1][0];t1=np.array([np.interp(full,P[0],P[1][:,k]) for k in range(3)]);dist=float(np.hypot(*(t1-t0)[:2]))*.01;dist=max(dist,float(np.linalg.norm(r[1][-1]-r[1][0])) if r else 0);pel[:,:2]-=np.outer(ts/full,(t1-t0)[:2]);pel[:,:2]-=pel[:,:2].mean(0)
        R=np.zeros((n,len(SKIN),4))
        for k,s in enumerate(SKIN):
            q=ch.get((s,'rotation'))
            if q is None:R[:,k]=nd[by[s]].get('rotation',[0,0,0,1]);continue
            v=q[1].copy()
            for i in range(1,len(v)):
                if v[i]@v[i-1]<0:v[i]*=-1
            R[:,k]=np.stack([np.interp(ts,q[0],v[:,c]) for c in range(4)],1)
        R/=np.linalg.norm(R,axis=2,keepdims=True);head['clips'][name]=dict(n=n,dur=T,loop=loop,speed=round(dist/full,3) if loop else 0,p=put((pel*100).round().astype('<i2').tobytes()),q=put((R*32767).round().astype('<i2').tobytes()));print(name,n,round(T,2),'m/s',head['clips'][name]['speed'])
    h=json.dumps(head,separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(OUT+'/people.bin','wb').write(struct.pack('<I',len(h))+h+out);print('people.bin',(len(h)+len(out))//1024,'kB')
