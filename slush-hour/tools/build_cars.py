"""Original, unbranded cars built like coachwork: a lofted body with glass, arches and lamps cut into it.
usage: python3 build_cars.py out.glb     forward=+Z in game. Each car exports as <Name> and <Name>_lo."""
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector, Matrix
from scipy.interpolate import PchipInterpolator as PCH
bpy.ops.wm.read_factory_settings(use_empty=True)
P=lambda s,z,x=0: Vector((x,-s,z))
def mat(n,c,r,m=0,e=None):
    k=bpy.data.materials.new(n);k.use_nodes=True;b=k.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if e:b.inputs['Emission Color'].default_value=(*e,1);b.inputs['Emission Strength'].default_value=1
    return k
M=dict(carpaint=mat('carpaint',(1,1,1),.28,.15),glass=mat('glass',(.012,.015,.018),.06,.1),trim=mat('trim',(.022,.022,.024),.6),tyre=mat('tyre',(.02,.02,.022),.92),alloy=mat('alloy',(.58,.59,.61),.3,.95),
 lamp=mat('lamp',(.75,.78,.82),.08,.5),drl=mat('drl',(.95,.96,1),.2,0,(1,1,1)),rear=mat('rear',(.32,.004,.006),.14),chrome=mat('chrome',(.75,.76,.78),.12,1),amber=mat('amber',(.8,.25,.01),.2),
 plateW=mat('plateW',(.8,.8,.76),.5),plateY=mat('plateY',(.75,.55,.04),.5),snowcap=mat('snowcap',(.86,.90,.96),.9),ink=mat('ink',(.01,.01,.01),.6),taxi=mat('taxilight',(.9,.5,.05),.4,0,(1,.5,.08)))
class Car:
    def __init__(c,name,L,W,wb,axf,r,top,bot,belt,roof,tumble=.17,nose=(11,2.5),tail=(15,2.6),n=9,flare=.02):
        c.name,c.L,c.W,c.r=name,L,W,r;c.F=axf;c.B=axf-wb;c.belt,c.roof,c.tumble,c.n,c.flare=belt,roof,tumble,n,flare;c.nose,c.tail=nose,tail
        t=np.array(sorted(top));b=np.array(sorted(bot));c.H=PCH(t[:,0],t[:,1]);c.Bt=PCH(b[:,0],b[:,1]);c.obs=[]
    def plan(c,s):
        e=max(-1,min(1,s/(c.L/2)));p,q=c.nose if e>0 else c.tail;return c.W/2*max(0,1-abs(e)**p)**(1/q)
    def x(c,s,z,d=0):
        H=float(c.H(s))-d;B=float(c.Bt(s))+d;w=c.plan(s)-d
        if z>=H or z<=B or w<=0:return 0.
        f=1.;bl=c.belt
        if z>bl:f-=c.tumble*((z-bl)/(c.roof-bl))**1.25
        else:f-=.055*((bl-z)/(bl-.2))**2.2
        # pressed swage line under the glass
        f+=.012*math.exp(-((z-(bl-.09))/.035)**2)
        for a in (c.F,c.B):
            q=math.hypot(s-a,z-c.r);f+=c.flare*math.exp(-((q-c.r*1.17)/.07)**2)*(1 if z<bl-.03 else 0)
        u=(z-B)/(H-B);k=max(0,min(1,(H-bl-.02)/.3));n=5.2+(c.n-5.2)*k
        return w*f*max(0,1-u**n)**(1/2.3)*min(1,(u/.05)**.5 if u<.05 else 1)
    def loft(c,d=0,ns=84,nr=17,zmin=None):
        # stations bunch up at the ends; rings follow height so glass and shoulder lines stay crisp
        g=np.linspace(-1,1,ns);S=np.sign(g)*(1-(1-np.abs(g))**1.7)*(c.L/2-d-.0008);v=[];f=[]
        for s in S:
            H=float(c.H(s))-d;B=float(c.Bt(s))+d
            if zmin: B=min(max(B,zmin),H-.004)
            us=np.concatenate([np.linspace(0,.94,nr-5),[.965,.98,.99,.997,1]])
            R=[(c.x(s,B+(H-B)*min(u,.99995),d) if 0<u<1 else 0,B+(H-B)*u) for u in us];R[0]=(c.x(s,B+(H-B)*.02,d)*.9,B)
            for x,z in R:v.append(P(s,z,x))
            for x,z in reversed(R[:-1]):v.append(P(s,z,-x))
        m=2*nr-1
        for i in range(ns-1):
            for j in range(m):f.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
        f.append(tuple(range(m-1,-1,-1)));f.append(tuple((ns-1)*m+j for j in range(m)))
        return mk(v,f)
def mk(v,f,m='carpaint'):
    me=bpy.data.meshes.new('m');me.from_pydata(v,[],f);bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00005);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
    o=bpy.data.objects.new('o',me);bpy.context.collection.objects.link(o);me.materials.append(M[m]);return o
def rnd(pts,r=.04,n=4):
    """round the corners of a polygon"""
    out=[];k=len(pts);pts=[Vector(p) for p in pts]
    for i in range(k):
        a,b,c=pts[i-1],pts[i],pts[(i+1)%k];da,dc=a-b,c-b;q=min(r,da.length*.45,dc.length*.45);p0,p1=b+da.normalized()*q,b+dc.normalized()*q
        for j in range(n+1):t=j/n;out.append(tuple(p0*(1-t)**2+b*2*t*(1-t)+p1*t*t))
    return out
def sideprism(pts,x0,x1,m='trim'): n=len(pts);return mk([P(s,z,x0) for s,z in pts]+[P(s,z,x1) for s,z in pts],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],m)
def frontprism(pts,s0,s1,m='trim'): n=len(pts);return mk([P(s0,z,x) for x,z in pts]+[P(s1,z,x) for x,z in pts],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],m)
def boolean(o,cut,op):
    md=o.modifiers.new('b','BOOLEAN');md.operation=op;md.solver='EXACT';md.object=cut;md.material_mode='TRANSFER'
    size=lambda m:sum(p.area for p in m.polygons)
    a0=size(o.data)
    for tr in range(6):   # exact booleans occasionally eat the whole body when faces line up; nudge and retry
        cut.location=(.0007*tr,.0011*tr,.0009*tr);bpy.context.view_layer.update()
        dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        if op!='DIFFERENCE' or size(me)>a0*.72:break
        print('retry',tr,len(o.data.polygons))
    o.modifiers.clear();o.data=me;bpy.data.objects.remove(cut);return o
def recolor(o,m): o.data.materials.clear();o.data.materials.append(M[m]);[setattr(p,'material_index',0) for p in o.data.polygons];return o
def lathe(prof,c,axis_x,m,seg=30):
    v=[];f=[];n=len(prof)
    for i in range(seg):
        a=2*math.pi*i/seg
        for r,x in prof:v.append(P(c[0]+math.cos(a)*r,c[1]+math.sin(a)*r,axis_x+x))
    for i in range(seg):
        for j in range(n-1):f.append((i*n+j,i*n+j+1,((i+1)%seg)*n+j+1,((i+1)%seg)*n+j))
    return mk(v,f,m)
def wheel(c,s,sd,style,out):
    r=c.r;x=sd*(c.W/2-.012);q=lambda a:[(R,-sd*d) for R,d in a]
    out.append(lathe(q([(r*.66,.02),(r*.70,.004),(r*.86,-.006),(r*.965,.012),(r,.04),(r,.17),(r*.96,.20),(r*.6,.20)]),(s,r),x,'tyre'))
    out.append(lathe(q([(r*.665,.012),(r*.645,.004),(r*.62,.012),(r*.60,.05),(r*.58,.14)]),(s,r),x,'alloy'));out.append(lathe(q([(r*.6,.085),(.001,.085)]),(s,r),x,'trim',18))
    if style=='steel': out.append(lathe(q([(r*.62,.02),(r*.5,.045),(r*.3,.03),(r*.18,.01),(.001,.008)]),(s,r),x,'alloy',24));return
    N={'five':5,'multi':10,'split':7}[style]
    for k in range(N):
        for off in ((-.10,.10) if style!='multi' else (0,)):
            a=2*math.pi*k/N;w=.034 if style=='five' else .02;a1=a+off*1.5;a0=a+off*.4;v=[]
            for R,aa,ww,d in ((r*.12,a0,w*.9,.012),(r*.4,(a0+a1)/2,w*.8,.02),(r*.635,a1,w,.010)):
                t=Vector((-math.sin(aa),math.cos(aa)));e=Vector((math.cos(aa),math.sin(aa)))*R
                for sg in (-1,1):p=e+t*sg*ww/2;v+= [P(s+p.x,r+p.y,x-sd*d),P(s+p.x,r+p.y,x-sd*(d+.035))]
            f=[]
            for i in (0,4):f+=[(i,i+4,i+6,i+2),(i+2,i+6,i+7,i+3),(i+1,i+5,i+4,i)]
            out.append(mk(v,f,'alloy'))
    out.append(lathe(q([(r*.17,.03),(r*.16,.008),(.001,.004)]),(s,r),x,'alloy',14))
def build(c,sidewin,ws,rw,head,tailL,grille,doors,handles,style='five',cab=False,van=False,mirror=None,roofbars=False,plastic=False,text='SN0 W8Y'):
    out=[];hw=c.W/2;body=c.loft()
    def ztop(s,x):
        hi=float(c.H(s))
        for z in np.linspace(hi,hi-.3,60):
            if c.x(s,z)>=x:return z
        return hi-.05
    gb=c.loft(.011,ns=50,nr=13,zmin=c.belt-.07);recolor(gb,'glass')
    for w in sidewin: body=boolean(body,sideprism(rnd(w,.045),-2,2),'DIFFERENCE')
    # screens: outline given as (half width, z) pairs bottom->top
    def scr(p,s0,s1): q=[(-x,z) for x,z in p]+[(x,z) for x,z in reversed(p)];return frontprism(rnd(q,.06),s0,s1)
    if ws: body=boolean(body,scr(ws[0],ws[1],ws[2]),'DIFFERENCE')
    if rw: body=boolean(body,scr(rw[0],rw[1],rw[2]),'DIFFERENCE')
    for a in (c.F,c.B):
        for sd in (1,-1):
            q=[(a+math.cos(t*2*math.pi/28)*(c.r+.055),c.r+.012+math.sin(t*2*math.pi/28)*(c.r+.055)) for t in range(28)];body=boolean(body,sideprism(q,sd*(hw-.30),sd*(hw+.3)),'DIFFERENCE')
    out+=[body,gb]
    def patch(pts,m,s0,s1,d,mirrorx=True,r=.03):
        for sd in ((1,-1) if mirrorx else (1,)):
            L=c.loft(-d) if d>0 else c.loft(-d);recolor(L,m);out.append(boolean(L,frontprism(rnd([(x*sd,z) for x,z in pts],r),s0,s1,m),'INTERSECT'))
    N=c.L/2
    for pts,m in head: patch(pts,m,N-.62,N+.1,.004 if m!='drl' else .007,r=.02)
    for pts,m in tailL: patch(pts,m,-N-.1,-N+.42,.005,r=.02)
    for pts,m in grille: patch(pts,m,N-.4,N+.1,.004,False,.03)
    rear=[(-hw*.66,.30),(hw*.66,.30),(hw*.60,.42),(-hw*.60,.42)];patch(rear,'trim',-N-.1,-N+.3,.003,False)
    # ribbons laid on the skin: shut lines, handles, sills
    def ribbon(line,w,m,d=.0016,close=False):
        pts=[]
        for (a,b) in zip(line,line[1:]+([line[0]] if close else [])):
            k=max(1,int(math.dist(a,b)/.05));pts+=[(a[0]+(b[0]-a[0])*i/k,a[1]+(b[1]-a[1])*i/k) for i in range(k)]
        pts.append(line[0] if close else line[-1])
        for sd in (1,-1):
            v=[];f=[]
            for i,(s,z) in enumerate(pts):
                a=pts[max(0,i-1)];b=pts[min(len(pts)-1,i+1)];t=Vector((b[0]-a[0],b[1]-a[1]));t=t.normalized() if t.length>1e-6 else Vector((1,0));nx,nz=-t.y*w/2,t.x*w/2
                for g in (1,-1):v.append(P(s+nx*g,z+nz*g,sd*(c.x(s+nx*g,z+nz*g)+d)))
                if i:f.append((2*i-2,2*i-1,2*i+1,2*i))
            out.append(mk(v,f,m))
    for d in doors: ribbon(d,.007,'ink')
    for (s,z) in handles: ribbon([(s-.085,z),(s+.085,z)],.026,'carpaint' if not plastic else 'trim',.022);ribbon([(s-.095,z-.004),(s+.095,z-.004)],.05,'ink',.001)
    sill=[(c.B+c.r+.09,.265),(c.F-c.r-.09,.265)];ribbon(sill,.10 if not plastic else .17,'trim',.004)
    if plastic:
        for a in (c.F,c.B): ribbon([(a+math.cos(t*math.pi/14)*(c.r+.085),c.r+.012+math.sin(t*math.pi/14)*(c.r+.085)) for t in range(15)],.07,'trim',.006)
    for a in (c.F,c.B):
        for sd in (1,-1):wheel(c,a,sd,style,out)
    ms,mz=mirror
    for sd in (1,-1):
        x=c.x(ms,mz)+.10;v=[];f=[];rr=[(.0,.0),(.35,.03),(.75,.065),(1,.075)]
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14,ring_count=8,radius=1,location=P(ms,mz+.055,sd*x));o=bpy.context.object;o.scale=(.105,.065,.075 if not van else .13);o.data.materials.append(M['carpaint'] if not(van or cab) else M['trim']);out.append(o)
        o=mk([P(ms-.066,mz+.055+dz,sd*(x+dx)) for dx,dz in ((-.08,-.05),(.08,-.045),(.075,.05),(-.075,.055))],[(0,1,2,3)],'chrome');out.append(o)
        out.append(sideprism([(ms-.03,mz-.03),(ms+.05,mz-.03),(ms+.02,mz+.04),(ms-.03,mz+.04)],sd*(x-.13),sd*(x-.03)))
    # wipers, antenna, roof furniture, plates
    if ws:
        for x0 in (-.12,.42):
            z0=ws[0][0][1]+.015;s0=max(s for s in np.linspace(0,N,200) if c.H(s)>z0)
            v=[P(s0+.02,z0,x0),P(s0+.02,z0+.012,x0),P(s0-.05,z0+.07,x0-.5),P(s0-.05,z0+.082,x0-.5)];out.append(mk(v,[(0,1,3,2)],'ink'))
    if roofbars:
        for sd in (1,-1):
            pts=[(s,ztop(s,hw*.62)+.03) for s in np.linspace(roofbars[0],roofbars[1],9)];cu=bpy.data.curves.new('t','CURVE');cu.dimensions='3D';cu.bevel_depth=.013;cu.bevel_resolution=1;sp=cu.splines.new('POLY');sp.points.add(len(pts)-1)
            for q,(s,z) in zip(sp.points,pts):q.co=(*P(s,z,sd*hw*.62),1)
            o=bpy.data.objects.new('t',cu);bpy.context.collection.objects.link(o);cu.materials.append(M['chrome']);out.append(o)
    if cab:
        s0,s1=.18,.36;z=float(c.H(.27));o=sideprism(rnd([(s0,z-.02),(s1,z-.02),(s1-.03,z+.115),(s0+.02,z+.115)],.03),-.24,.24,'taxi');out.append(o)
    def plate(s,z,m,flip):
        out.append(mk([P(s,z-.056,-.26),P(s,z-.056,.26),P(s,z+.056,.26),P(s,z+.056,-.26)],[(0,1,2,3)],m))
        cu=bpy.data.curves.new('x','FONT');cu.body=text;cu.size=.115;cu.align_x='CENTER';cu.align_y='CENTER';cu.resolution_u=1;o=bpy.data.objects.new('x',cu);bpy.context.collection.objects.link(o);cu.materials.append(M['ink'])
        o.matrix_world=Matrix.Translation(P(s+(.007 if not flip else -.007),z))@Matrix.Rotation(math.pi if flip else 0,4,'Z')@Matrix.Rotation(math.pi/2,4,'X');out.append(o)
    plate(N+.036,.40,'plateW',False);zr=.80 if not van else .62;zr=min(zr,c.belt-.17);plate(-N-.034,zr,'plateY',True)
    finish(c.name,out)
    # settled snow, as a separate object so only parked cars wear it
    sn=[];rs=[s for s in np.linspace(-c.L/2,c.L/2,400) if c.H(s)>c.roof-.10]
    def cap(a,b,w):
        q=np.linspace(a,b,12);pts=[(s,float(c.H(s))-.05) for s in q]+[(s,float(c.H(s))+.2) for s in q[::-1]]
        L=recolor(c.loft(-.05,ns=60,nr=14),'snowcap');L=boolean(L,sideprism(pts,-w,w,'snowcap'),'INTERSECT');bm=bmesh.new();bm.from_mesh(L.data);bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.z<-.5],context='FACES');bm.to_mesh(L.data);bm.free();sn.append(L)
    if cab: rs=[s for s in rs if s<.12]
    cap(min(rs)+.05,max(rs)-.06,hw*(1-c.tumble)-.09)
    hb=[s for s in np.linspace(0,c.L/2,300) if c.H(s)<c.belt+.02];cap(min(hb)+.06,c.L/2-.24,hw-.17)
    finish(c.name+'_snow',sn,False)
DONE=[]
def finish(name,obs,lod=True):
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();bm=bmesh.new();mats=[]
    for o in obs:
        ev=o.evaluated_get(dg);tm=ev.to_mesh();ml=[m for m in tm.materials] or [o.data.materials[0]]
        t=bmesh.new();t.from_mesh(tm);t.transform(o.matrix_world)
        for f in t.faces:
            m=ml[min(f.material_index,len(ml)-1)];m=bpy.data.materials[m.name.split('.')[0]] if m else M['trim']
            if m not in mats:mats.append(m)
            f.material_index=mats.index(m);f.smooth=True
        bmesh.ops.triangulate(t,faces=[f for f in t.faces if len(f.verts)>4])
        for e in t.edges:e.smooth=not(len(e.link_faces)==2 and (e.calc_face_angle(0)>.6 or e.link_faces[0].material_index!=e.link_faces[1].material_index))
        t2=bpy.data.meshes.new('q');t.to_mesh(t2);t.free();bm.from_mesh(t2)
    bmesh.ops.triangulate(bm,faces=bm.faces)
    # drop faces nobody can see (inside the shell)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);n=len(bm.faces);bm.free()
    for m in mats:me.materials.append(m)
    me.validate()
    if not lod:
        for o in obs:bpy.data.objects.remove(o)
        DONE.append((name,me));print(name,n);return
    lo=bpy.data.objects.new(name+'_lo',me.copy());bpy.context.collection.objects.link(lo);bm=bmesh.new();bm.from_mesh(lo.data);ink=mats.index(M['ink']);bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index==ink],context='FACES');bm.to_mesh(lo.data);bm.free()
    md=lo.modifiers.new('d','DECIMATE');md.ratio=.16;md2=bpy.data.meshes.new_from_object(lo.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(lo);print(name,n,len(md2.polygons))
    for o in obs:bpy.data.objects.remove(o)
    DONE.extend([(name,me),(name+'_lo',md2)])
def BOT(L,h=.2): return [(-L/2,.42),(-L/2+.12,h+.05),(-L/2+.4,h),(L/2-.45,h-.02),(L/2-.14,h+.02),(L/2,.36)]
only=sys.argv[2].split(',') if len(sys.argv)>2 else None
want=lambda n: not only or n in only
if want('Hatch'):
    L=4.05;c=Car('Hatch',L,1.78,2.56,1.22,.315,[(L/2,.52),(L/2-.05,.68),(L/2-.20,.79),(1.45,.88),(1.02,.985),(.30,1.40),(-.2,1.475),(-1.0,1.455),(-1.55,1.36),(-1.86,.98),(-L/2+.03,.78),(-L/2,.60)],BOT(L),.93,1.47)
    build(c,[[(.86,.955),(.22,1.345),(-.26,1.395),(-.26,.955)],[(-.34,.955),(-.34,1.395),(-.95,1.365),(-1.28,1.10),(-1.22,.965)]],([(0.615,1.0),(0.490,1.40)],.05,1.4),([(0.555,1.04),(0.440,1.36)],-1.0,-2.2),
     [([(.44,.665),(.82,.70),(.88,.80),(.56,.765)],'lamp'),([(.47,.660),(.86,.695),(.86,.712),(.47,.677)],'drl')],[([(.56,.80),(.90,.80),(.90,1.0),(.66,.97)],'rear')],[([(-.40,.665),(.40,.665),(.40,.735),(-.40,.735)],'trim'),([(-.55,.27),(.55,.27),(.46,.45),(-.46,.45)],'trim')],
     [[(.93,.95),(.80,.62),(.84,.30),(-.18,.30),(-.30,.55),(-.30,.95)],[(-.30,.95),(-.30,.55),(-.20,.30),(-.72,.30),(-.98,.62),(-1.12,.95)]],[(-.10,.83),(-1.0,.83)],'five',mirror=(.72,.96),text='BR12 RRR')
if want('Saloon'):
    L=4.75;c=Car('Saloon',L,1.84,2.86,1.46,.335,[(L/2,.50),(L/2-.05,.66),(L/2-.22,.76),(1.6,.87),(1.05,.96),(.25,1.36),(-.3,1.44),(-.9,1.42),(-1.45,1.24),(-1.86,1.02),(-2.2,.99),(-L/2+.02,.86),(-L/2,.62)],BOT(L),.92,1.44,.20)
    build(c,[[(.84,.945),(.16,1.315),(-.30,1.365),(-.30,.945)],[(-.38,.945),(-.38,1.365),(-.95,1.325),(-1.38,1.10),(-1.30,.955)]],([(0.635,.98),(0.500,1.37)],.0,1.5),([(0.615,1.05),(0.490,1.345)],-.7,-1.95),
     [([(.44,.625),(.86,.67),(.90,.75),(.52,.715)],'lamp'),([(.46,.70),(.88,.738),(.88,.752),(.46,.714)],'drl')],[([(.40,.80),(.92,.80),(.92,.92),(.46,.90)],'rear')],[([(-.40,.47),(.40,.47),(.43,.69),(-.43,.69)],'trim'),([(-.75,.27),(.75,.27),(.70,.38),(-.70,.38)],'trim')],
     [[(.92,.94),(.86,.60),(.90,.30),(-.22,.30),(-.34,.55),(-.34,.94)],[(-.34,.94),(-.34,.55),(-.24,.30),(-.92,.30),(-1.14,.62),(-1.22,.94)]],[(-.14,.82),(-1.06,.82)],'split',mirror=(.70,.95),text='G1T 0UT')
if want('Estate'):
    L=4.72;c=Car('Estate',L,1.82,2.80,1.44,.33,[(L/2,.50),(L/2-.05,.67),(L/2-.22,.78),(1.6,.88),(1.08,.97),(.30,1.38),(-.2,1.46),(-1.3,1.45),(-1.85,1.36),(-2.18,1.0),(-L/2+.03,.80),(-L/2,.62)],BOT(L),.93,1.46)
    build(c,[[(.86,.955),(.20,1.335),(-.28,1.385),(-.28,.955)],[(-.36,.955),(-.36,1.385),(-1.05,1.375),(-1.05,.955)],[(-1.13,.96),(-1.13,1.37),(-1.62,1.33),(-1.84,1.08),(-1.80,.98)]],([(0.625,.99),(0.490,1.39)],.0,1.5),([(0.575,1.04),(0.460,1.36)],-1.3,-2.5),
     [([(.44,.64),(.84,.68),(.89,.78),(.54,.74)],'lamp'),([(.46,.635),(.87,.675),(.87,.69),(.46,.65)],'drl')],[([(.60,.76),(.92,.76),(.90,1.12),(.70,1.10)],'rear')],[([(-.42,.52),(.42,.52),(.42,.71),(-.42,.71)],'trim'),([(-.66,.27),(.66,.27),(.58,.42),(-.58,.42)],'trim')],
     [[(.92,.95),(.84,.62),(.88,.30),(-.20,.30),(-.32,.55),(-.32,.95)],[(-.32,.95),(-.32,.55),(-.22,.30),(-.88,.30),(-1.02,.60),(-1.09,.95)]],[(-.12,.83),(-.92,.83)],'multi',mirror=(.72,.96),roofbars=(-.05,-1.7),text='W37 FEET')
if want('SUV'):
    L=4.5;c=Car('SUV',L,1.90,2.68,1.36,.375,[(L/2,.62),(L/2-.05,.86),(L/2-.18,.98),(1.5,1.07),(1.12,1.15),(.45,1.56),(-.1,1.66),(-1.1,1.64),(-1.7,1.52),(-2.0,1.12),(-L/2+.03,.92),(-L/2,.68)],BOT(L,.27),1.10,1.66,.16)
    build(c,[[(.94,1.125),(.36,1.52),(-.22,1.575),(-.22,1.125)],[(-.30,1.125),(-.30,1.575),(-.98,1.555),(-1.02,1.125)],[(-1.10,1.13),(-1.07,1.545),(-1.44,1.47),(-1.62,1.20)]],([(0.655,1.17),(0.530,1.58)],.1,1.6),([(0.575,1.20),(0.490,1.53)],-1.2,-2.3),
     [([(.46,.83),(.88,.87),(.93,.96),(.52,.93)],'lamp'),([(.46,.60),(.80,.62),(.80,.66),(.46,.64)],'drl')],[([(.52,.96),(.95,.96),(.95,1.08),(.60,1.06)],'rear')],[([(-.44,.62),(.44,.62),(.46,.93),(-.46,.93)],'trim'),([(-.70,.33),(.70,.33),(.62,.48),(-.62,.48)],'trim')],
     [[(1.0,1.12),(.86,.75),(.90,.40),(-.14,.40),(-.26,.65),(-.26,1.12)],[(-.26,1.12),(-.26,.65),(-.16,.40),(-.72,.40),(-.98,.76),(-1.06,1.12)]],[(-.06,1.0),(-.88,1.0)],'split',mirror=(.80,1.14),plastic=True,roofbars=(.0,-1.5),text='SCH0 0L')
if want('Micro'):
    L=3.55;c=Car('Micro',L,1.64,2.32,1.14,.29,[(L/2,.52),(L/2-.05,.72),(L/2-.18,.84),(1.2,.93),(.92,1.03),(.32,1.42),(-.15,1.50),(-.95,1.48),(-1.42,1.36),(-1.62,1.02),(-L/2+.02,.80),(-L/2,.60)],BOT(L),.95,1.50,.15,nose=(8,2.4),tail=(11,2.5))
    build(c,[[(.80,.985),(.22,1.38),(-.48,1.425),(-.48,.985)],[(-.56,.985),(-.56,1.42),(-1.02,1.375),(-1.24,1.10),(-1.18,.995)]],([(0.575,1.05),(0.460,1.43)],.05,1.35),([(0.495,1.08),(0.410,1.39)],-.9,-1.9),
     [([(.44,.68),(.54,.64),(.66,.68),(.70,.78),(.64,.86),(.52,.86),(.44,.79)],'lamp'),([(.53,.72),(.61,.72),(.61,.80),(.53,.80)],'drl')],[([(.60,.86),(.80,.86),(.80,1.05),(.64,1.05)],'rear')],[([(-.36,.70),(.36,.70),(.36,.735),(-.36,.735)],'chrome'),([(-.48,.28),(.48,.28),(.42,.42),(-.42,.42)],'trim')],
     [[(.88,.98),(.74,.62),(.78,.30),(-.40,.30),(-.52,.56),(-.52,.98)]],[(-.36,.86)],'steel',mirror=(.70,.99),text='L1L CAR')
if want('Cab'):
    L=4.85;c=Car('Cab',L,1.88,2.98,1.52,.34,[(L/2,.55),(L/2-.05,.80),(L/2-.18,.94),(1.75,1.06),(1.28,1.14),(.74,1.66),(.2,1.83),(-1.1,1.84),(-1.75,1.76),(-2.1,1.26),(-2.3,1.10),(-L/2+.01,.88),(-L/2,.62)],BOT(L,.22),1.08,1.84,.13,nose=(8,2.3),n=11)
    build(c,[[(1.08,1.105),(.62,1.62),(.12,1.70),(.12,1.105)],[(.04,1.105),(.04,1.705),(-.92,1.715),(-.92,1.105)],[(-1.0,1.105),(-1.0,1.71),(-1.46,1.68),(-1.74,1.36),(-1.74,1.12)]],([(0.635,1.17),(0.530,1.70)],.3,1.8),([(0.535,1.30),(0.470,1.68)],-1.3,-2.6),
     [([(.52,.70),(.62,.66),(.74,.70),(.78,.80),(.72,.90),(.58,.90),(.51,.81)],'lamp'),([(.58,.74),(.70,.74),(.70,.76),(.58,.76)],'drl'),([(.50,.60),(.70,.60),(.70,.63),(.50,.63)],'amber')],[([(.70,.74),(.90,.74),(.88,1.02),(.74,1.02)],'rear')],[([(-.32,.52),(.32,.52),(.38,.90),(.28,.97),(-.28,.97),(-.38,.90)],'chrome'),([(-.28,.55),(.28,.55),(.34,.89),(.25,.94),(-.25,.94),(-.34,.89)],'trim'),([(-.7,.28),(.7,.28),(.64,.42),(-.64,.42)],'trim')],
     [[(1.14,1.10),(1.04,.70),(1.08,.32),(.20,.32),(.08,.55),(.08,1.10)],[(.08,1.10),(.08,.32),(-.92,.32),(-.96,.7),(-.96,1.10)]],[(.26,.97),(-.12,.97)],'steel',cab=True,mirror=(.94,1.12),text='H4K NEY')
if want('Van'):
    L=5.4;c=Car('Van',L,2.0,3.30,1.86,.345,[(L/2,.60),(L/2-.05,.86),(L/2-.2,1.02),(2.05,1.14),(1.75,1.28),(1.10,1.92),(.8,2.04),(-1.0,2.08),(-2.4,2.06),(-2.6,1.98),(-L/2+.015,1.7),(-L/2,.7)],BOT(L,.24),1.16,2.08,.09,tail=(26,2.6),n=10)
    build(c,[[(1.60,1.20),(1.10,1.72),(.72,1.76),(.72,1.20)]],([(0.755,1.30),(0.670,1.90)],.6,2.3),([(0.675,1.25),(0.670,1.78)],-2.2,-3),
     [([(.56,.84),(.90,.88),(.95,1.02),(.70,1.02)],'lamp'),([(.58,.82),(.92,.86),(.92,.875),(.58,.835)],'drl')],[([(.88,.80),(.97,.80),(.97,1.35),(.88,1.35)],'rear')],[([(-.5,.70),(.5,.70),(.5,.93),(-.5,.93)],'trim'),([(-.95,.30),(.95,.30),(.95,.58),(-.95,.58)],'trim')],
     [[(1.72,1.18),(1.42,.80),(1.42,.34),(.66,.34),(.66,1.80)],[(.60,1.84),(.60,.34),(-.62,.34),(-.62,1.84),(.60,1.84)],[(-.70,1.30),(-2.5,1.30)]],[(.78,1.05),(.48,1.05)],'steel',van=True,mirror=(1.42,1.22),text='WH1 TE')
for o in list(bpy.data.objects):bpy.data.objects.remove(o)
for n,me in DONE:o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o)
bpy.ops.export_scene.gltf(filepath=sys.argv[1],export_format='GLB',export_yup=True,export_animations=False)
