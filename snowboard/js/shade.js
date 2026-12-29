// Shared atmosphere, lamp light and the snow/rock surface shader, patched into three's own materials.
import * as T from '../lib/three.module.min.js';
import { fbm, noise, rng, hash, clamp, smooth } from './util.js';

export const U = {
  uSun: { value: new T.Vector3(0, 1, 0) }, uHaze: { value: new T.Color() }, uHazeSun: { value: new T.Color() }, uHazeD: { value: 0.001 }, uSea: { value: -130 },
  uTime: { value: 0 }, uRider: { value: new T.Vector4() }, uTrail: { value: null }, uSnow: { value: null }, uTracks: { value: null }, uCord: { value: null },
  uGroom: { value: 1 }, uTracked: { value: 1 }, uLamp: { value: new T.Vector4(0, 45, 22, 0.3) }, uGlow: { value: new T.Color(1, 0.96, 0.88) }, uFlut: { value: 0 }, uLava: { value: 0 }, uCloth: { value: 0 },
};
export const TRAIL = 24;

export const HAZE = /* glsl */`
uniform vec3 uSun, uHaze, uHazeSun, uGlow; uniform float uHazeD, uSea, uTime; uniform vec4 uLamp;
vec3 hazeCol(vec3 rd){ float s=max(dot(rd,uSun),0.); return mix(uHaze,uHazeSun,clamp(pow(s,7.)*.75+.25*s*s,0.,1.)); }
vec3 haze(vec3 c, vec3 wp, float k){
  vec3 v=wp-cameraPosition; float d=length(v); vec3 rd=v/d;
  float f=1.-exp(-d*uHazeD*k);
  float w=sin(wp.x*.011+wp.z*.006)*9.+sin(wp.z*.019-wp.x*.008+1.3)*6.+sin(wp.x*.043+wp.z*.037)*2.5;
  float sea=smoothstep(26.,-62.,v.y-uSea+w*smoothstep(150.,500.,d));
  f=1.-(1.-f)*(1.-sea);
  return mix(c,hazeCol(rd)*(1.+.18*sea),f); }
vec3 lampLight(vec3 p, vec3 n){
  if(uLamp.x<=0.) return vec3(0.);
  float k0=floor(-p.z/uLamp.y+.5); float e=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j+=2){
    float s=(k0+float(i))*uLamp.y; vec3 L=vec3(float(j)*uLamp.z,-uLamp.w*s+12.5,-s)-p; float q=dot(L,L);
    e+=(max(dot(n,L)/sqrt(q),0.)*.97+.03)*1.25/(1.+q*.0062); }
  return uGlow*e*uLamp.x; }
`;

// Adds world position, aerial haze and lamps to any built-in material. `frag` runs once the normal is known.
export function patch(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime, uFlut;\n' + (o.vpars || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
      .replace('#include <project_vertex>', `vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal;
        #ifdef USE_INSTANCING
          wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_;
        #endif
        vWP=(modelMatrix*wp_).xyz; vWN=normalize(mat3(modelMatrix)*wn_);\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n' + HAZE + (o.fpars || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.frag || ''))
      .replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*lampLight(vWP,inverseTransformDirection(normal,viewMatrix));
        ${o.post || ''}
        outgoingLight=haze(outgoingLight,vWP,1.);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => o.key || 'p';
  return m;
}

const ROCK = /* glsl */`
vec3 rockCol(vec3 p, vec3 n, out vec2 g){
  vec2 q=abs(n.x)>abs(n.z)?p.zy:p.xy; vec4 a=texture2D(uSnow,q*vec2(.05,.035)),b=texture2D(uSnow,q*vec2(.31,.19)),c=texture2D(uSnow,p.xz*.013);
  g=(a.xy-.5)*1.5+(b.xy-.5)*1.3; float h=a.w*.6+b.w*.4; float strata=sin(p.y*1.7+a.w*9.+c.w*7.)*.5+.5;
  vec3 k=mix(vec3(.055,.056,.062),vec3(.24,.22,.205),smoothstep(.2,.85,h)); k=mix(k,vec3(.20,.15,.115),strata*.4*c.w); return k*(.65+.7*b.w); }
`;
export function snowMaterial() {
  return patch(new T.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }), {
    key: 'snow', vpars: 'attribute vec2 aU; varying vec2 vU;', vert: 'vU=aU;',
    fpars: `varying vec2 vU; uniform sampler2D uSnow,uTracks,uCord,uTrail; uniform vec4 uRider; uniform float uGroom,uTracked,uLava; float gGlint, gRock, gHot;
      float trailH(vec2 p){ vec4 t=texture2D(uTrail,p/${TRAIL}.); return t.g*.55-t.r; }` + ROCK,
    frag: /* glsl */`{
      vec3 N=normalize(vWN); float d=distance(vWP,cameraPosition); float near=smoothstep(60.,4.,d);
      vec4 a=texture2D(uSnow,vWP.xz*.83), b=texture2D(uSnow,vWP.xz*.092+.3), c=texture2D(uSnow,vWP.xz*.0121+.6);
      vec2 rg; float steep=N.y+(b.w-.5)*.16*smoothstep(140.,30.,d)+(c.w-.5)*.42; gRock=smoothstep(.74,.62,steep)*vU.y;
      float gm=uGroom*(1.-smoothstep(.0,1.,(abs(vU.x)-uLamp.z+4.)/5.))*smoothstep(.5,.85,N.y);
      vec2 g=(a.xy-.5)*mix(.26,.10,gm)*(.35+.65*near)+(b.xy-.5)*mix(.5,.13,gm)+(c.xy-.5)*mix(.35,.1,gm);
      if(gm>.01){ vec4 k=texture2D(uCord,vec2(vU.x*1.5,vWP.z*.05)); g.x+=(k.x-.5)*.40*gm*smoothstep(24.,6.,d)*(.4+1.1*c.w); g.x+=(texture2D(uSnow,vec2(vU.x*.9,vWP.z*.012)).x-.5)*.22*gm*smoothstep(120.,20.,d); }
      vec4 tk=texture2D(uTracks,vec2(vU.x,vWP.z*.62)*.032); vec4 tk2=texture2D(uTracks,vec2(vU.x*.8+7.,vWP.z*.4)*.05+.37);
      float tw=uTracked*smoothstep(uLamp.z+18.,uLamp.z-6.,abs(vU.x))*smoothstep(170.,20.,d); g+=((tk.xy-.5)*1.1+(tk2.xy-.5)*.6)*tw; float cav=(tk.z-.5)*tw;
      float rd=distance(vWP,uRider.xyz);
      if(rd<13.&&vU.y>-1.){ float e=.035; float h0=trailH(vWP.xz); vec2 dg=vec2(trailH(vWP.xz+vec2(e,0.))-h0,trailH(vWP.xz+vec2(0.,e))-h0)/e; float f=smoothstep(13.,9.,rd); dg/=1.+.07*length(dg); g-=dg*.075*f; cav+=(min(h0,0.)*.34+max(h0,0.)*.12)*f; }
      vec3 rk=rockCol(vWP,N,rg); vec3 nW=normalize(N+vec3(g.x,0.,g.y)*(1.-gRock)+vec3(rg.x,rg.y*.5,rg.x*.6)*gRock);
      normal=normalize((viewMatrix*vec4(nW,0.)).xyz);
      vec3 sn=vec3(.93,.945,.965)*(1.+cav*.42)*(.955+.09*b.w); vec3 al=mix(sn*vColor.rgb,rk,gRock);
      vec3 q=vWP-uRider.xyz; al*=1.-.5*exp(-dot(q.xz,q.xz)*3.2)*uRider.w;
      gHot=0.; if(uLava>0.){ float o=smoothstep(uLamp.z-1.,uLamp.z+9.,abs(vU.x)+(c.w-.5)*16.); vec2 q=vWP.xz*vec2(.030,.012); float r1=abs(texture2D(uSnow,q+vec2(0.,uTime*.0012)).w-.5), r2=abs(texture2D(uSnow,q*3.1+.4).w-.5); float ash=o*smoothstep(.30,.62,c.w*.5+b.w*.3+.22); diffuseColor.rgb=al=mix(al,vec3(.045,.04,.042)*(.6+b.w),ash);
        float cr=smoothstep(.075,.012,r1)*o, cr2=smoothstep(.022,.0,r2)*o*.45; gHot=max(cr,cr2*smoothstep(.16,.03,r1)); diffuseColor.rgb*=1.-gHot*.9; }
      diffuseColor.rgb=al*(1.-gHot*.9); gGlint=a.z; }`,
    post: /* glsl */`{ vec3 rd=normalize(vWP-cameraPosition); float d=distance(vWP,cameraPosition); float fw=pow(max(dot(rd,uSun),0.),5.);
      outgoingLight+=reflectedLight.directDiffuse*fw*.45*(1.-gRock); float wr=1.-smoothstep(0.,.5,dot(normal,(viewMatrix*vec4(uSun,0.)).xyz)); outgoingLight+=reflectedLight.indirectDiffuse*vec3(-.03,.03,.10)*wr*(1.-gRock);
      vec3 h=normalize(uSun-rd); float sp=fract(gGlint*37.+dot(rd,vec3(19.,31.,23.))*.55); float m=step(.982,gGlint)*smoothstep(.80,1.,sp)*smoothstep(26.,3.,d)*(1.-gRock);
      outgoingLight+=m*(reflectedLight.directDiffuse*7.+vec3(.05));
      if(gHot>0.) outgoingLight+=mix(vec3(1.5,.13,.02),vec3(3.8,1.15,.16),gHot*gHot)*gHot*(1.+.25*sin(uTime*1.7+vWP.z*.12)); }`,
  });
}
export function rockMaterial() {
  return patch(new T.MeshLambertMaterial(), { key: 'rock', fpars: 'uniform sampler2D uSnow;' + ROCK, frag: `{ vec3 N=normalize(vWN); vec2 g; vec3 c=rockCol(vWP,N,g); float s=smoothstep(.42,.66,N.y+(texture2D(uSnow,vWP.xz*.3).w-.5)*.6);
      vec3 nW=normalize(N+vec3(g.x,g.y*.5,g.x*.6)*(1.-s*.85)); normal=normalize((viewMatrix*vec4(nW,0.)).xyz); diffuseColor.rgb=mix(c,vec3(.93,.945,.965),s); }` });
}

function dataTex(d, n, aniso) { const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }
export function makeTextures(aniso) {
  { const n = 512, h = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fbm(x / n * 6, y / n * 6, 6, 3, 6) * 0.5 + 0.5;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, gx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], gy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      d[i * 4] = clamp(0.5 - gx * 7) * 255; d[i * 4 + 1] = clamp(0.5 - gy * 7) * 255; d[i * 4 + 2] = hash(x, y, 9) * 255; d[i * 4 + 3] = clamp((h[i] - 0.5) * 1.5 + 0.5) * 255; }
    U.uSnow.value = dataTex(d, n, aniso); }
  { const n = 64, d = new Uint8Array(n * n * 4); // corduroy: 8 ridges per tile
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = 127 + 120 * Math.cos(x / n * Math.PI * 2 * 8) * (0.8 + 0.2 * noise(x / 4, y / 8, 2, 8)); d[i + 1] = 127; d[i + 2] = 127; d[i + 3] = 255; }
    U.uCord.value = dataTex(d, n, aniso); }
  { const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }), R = rng(4);
    g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
    for (let k = 0; k < 46; k++) { // old ski and board tracks, wrapped so the tile repeats
      const x0 = R() * n, a = 12 + R() * 70, w = 1 + Math.floor(R() * 3), ph = R() * 6.28, two = R() < 0.6, wd = two ? 2.2 : 5 + R() * 5, dr = (Math.round(R() * 2) - 1) * n * (R() < 0.3 ? 1 : 0);
      for (const [lw, col] of [[wd * 2.4, 'rgba(190,190,190,.35)'], [wd, 'rgba(40,40,40,.6)']]) for (const o of two ? [-5, 5] : [0]) for (const wx of [-n, 0, n]) for (const wy of [0]) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 64; i++) { const t = i / 64, x = x0 + o + wx + Math.sin(t * Math.PI * 2 * w + ph) * a + dr * t, y = t * n; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
    const s = g.getImageData(0, 0, n, n).data, d = new Uint8Array(n * n * 4), q = (x, y) => s[(((y + n) % n) * n + (x + n) % n) * 4];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; d[i] = clamp(127 - (q(x + 1, y) - q(x - 1, y)) * 0.9, 0, 255); d[i + 1] = clamp(127 - (q(x, y + 1) - q(x, y - 1)) * 0.9, 0, 255); d[i + 2] = q(x, y); d[i + 3] = 255; }
    U.uTracks.value = dataTex(d, n, aniso); }
}

// --- sky
export function makeSky() {
  const u = { ...U, uTop: { value: new T.Color() }, uMid: { value: new T.Color() }, uHor: { value: new T.Color() }, uCloud: { value: 0.4 }, uNight: { value: 0 }, uSunC: { value: new T.Color() }, uDisk: { value: 1 } };
  const m = new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*50.,1.); gl_Position=p.xyww; }',
    fragmentShader: HAZE + /* glsl */`varying vec3 vD; uniform vec3 uTop,uMid,uHor,uSunC; uniform float uCloud,uNight,uDisk; uniform sampler2D uSnow;
    float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){ vec3 d=normalize(vD); float y=d.y, s=max(dot(d,uSun),0.);
      vec3 c=mix(uHor,uMid,smoothstep(0.,.22,y)); c=mix(c,uTop,smoothstep(.12,.85,y)); c=mix(c,uHazeSun,.5*pow(s,5.)*exp(-max(y,0.)*3.));
      if(uNight>0.){ vec3 q=d*170.; vec3 i=floor(q); float r=h3(i); vec3 f=fract(q)-.5; c+=step(.985,r)*smoothstep(.22,.0,length(f))*fract(r*91.)*1.4*uNight*smoothstep(.02,.3,y);
        float ax=d.x/(y+.35), n=texture2D(uSnow,vec2(ax*.13+uTime*.0016,.2)).w, n2=texture2D(uSnow,vec2(ax*.7,.4+uTime*.004)).w;
        float bn=exp(-pow((y-.27-n*.26)*(y>.27+n*.26?4.2:15.),2.)); c+=(mix(vec3(.05,.75,.42),vec3(.12,.42,.5),smoothstep(.3,.75,y)))*bn*(.35+n2*.9)*.3*step(.9,uNight); }
      vec2 uv=d.xz/(y+.12); float k=texture2D(uSnow,uv*vec2(.055,.022)+uTime*.0004).w*.62+texture2D(uSnow,uv.yx*vec2(.13,.06)+.4).w*.28+texture2D(uSnow,uv*.4).w*.1;
      float cl=smoothstep(.72-uCloud*.32,.95,k)*smoothstep(.02,.22,y); c=mix(c,mix(uHor*1.05,uSunC,.35+.6*pow(s,3.)),cl*.75);
      c+=uSunC*(pow(s,900.)*2.2+pow(s,60.)*.22+pow(s,9.)*.08)*uDisk; c+=uSunC*smoothstep(.99985,.99993,dot(d,uSun))*18.*uDisk;
      vec3 hz=hazeCol(d); c=mix(hz*1.12,c,smoothstep(-.05,.075,y));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  m.frustumCulled = false; m.renderOrder = -10; m.u = u; return m;
}

// --- sea of cloud filling the valley
export function makeSea() {
  const u = { ...U, uSunC: { value: new T.Color() }, uAmb: { value: new T.Color() } }, m = new T.Mesh(new T.RingGeometry(60, 7600, 64, 24).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vWP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: HAZE + `varying vec3 vWP; uniform sampler2D uSnow; uniform vec3 uSunC,uAmb;
      float f(vec2 p){ return texture2D(uSnow,p*.00021+uTime*.00012).w*.55+texture2D(uSnow,p.yx*.0008+uTime*.0002).w*.3+texture2D(uSnow,p*.0021).w*.15; }
      void main(){ float d=distance(vWP,cameraPosition); vec2 p=vWP.xz; vec2 s=normalize(uSun.xz)*mix(45.,160.,smoothstep(400.,4000.,d)); float h=f(p), h2=f(p+s); float l=clamp(.62+(h-h2)*3.4+(h-.5)*.7,0.,1.3);
        vec3 c=uAmb*(.55+.35*h)+uSunC*l*.62; c=mix(c,hazeCol(normalize(vWP-cameraPosition))*1.1,1.-exp(-d*.00017)); float a=smoothstep(170.,520.,d)*smoothstep(.12,.42,h+smoothstep(300.,1500.,d)*.5)*smoothstep(7500.,5200.,d);
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 1; m.u = u; return m;
}

// --- distant range, from the eroded height field
export class Peaks {
  constructor(img, ntex) {
    const n = this.n = img.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const p = g.getImageData(0, 0, n, n).data; this.h = new Float32Array(n * n); for (let i = 0; i < n * n; i++) this.h[i] = (p[i * 4] * 256 + p[i * 4 + 1]) / 65535 * 3200;
    this.W = 14000; this.group = new T.Group(); this.sh = new Uint8Array(256 * 256 * 4); this.shT = new T.DataTexture(this.sh, 256, 256); this.shT.minFilter = this.shT.magFilter = T.LinearFilter;
    ntex.anisotropy = 4; this.ys = 0.66;
    this.mat = new T.ShaderMaterial({ uniforms: { ...U, uN: { value: ntex }, uS: { value: this.shT }, uYs: { value: this.ys }, uSunC: { value: new T.Color() }, uAmb: { value: new T.Color() } },
      vertexShader: 'varying vec3 vWP; varying vec3 vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: HAZE + /* glsl */`varying vec3 vWP,vL; uniform sampler2D uN,uS,uSnow; uniform float uYs; uniform vec3 uSunC,uAmb; uniform mat4 modelMatrix;
      void main(){ vec2 uv=vL.xz/14000.+.5; vec3 t=texture2D(uN,uv).xyz; vec2 nn=t.xy*2.-1.; float ny=sqrt(max(.02,1.-dot(nn,nn)));
        vec4 dt=texture2D(uSnow,vL.xz*.0021), d2=texture2D(uSnow,vL.xz*.0083), sk=texture2D(uSnow,vec2(vL.x+vL.z,vL.y*.35)*.006);
        vec4 d3=texture2D(uSnow,vL.xz*.031+.3); float fd=smoothstep(4600.,1300.,distance(vWP,cameraPosition)); vec2 fl=vec2(d2.x-.5,d2.y-.5)*.62+vec2(d3.x-.5,d3.y-.5)*.75*fd; vec3 n=normalize(vec3(nn.x*uYs,ny,nn.y*uYs)*1.12+vec3(dt.x-.5,0.,dt.y-.5)*.55+vec3(fl.x,0.,fl.y));
        float sl=normalize(vec3(nn.x*uYs,ny,nn.y*uYs)).y; float rock=smoothstep(.78,.69,sl+(dt.w-.5)*.24+(d2.w-.5)*.26+(sk.w-.5)*.2+(d3.w-.5)*.3*fd);
        vec3 rc=mix(vec3(.035,.037,.044),vec3(.20,.185,.175),clamp(sk.w*.5+d2.w*.3+(d3.w-.3)*.7*fd,0.,1.)); vec3 al=mix(vec3(.92,.94,.97),rc,rock*.93);
        vec3 wn=normalize(mat3(modelMatrix)*n); float sh=texture2D(uS,uv).x; float l=max(dot(wn,uSun),0.)*sh;
        vec3 c=al*(uSunC*l+uAmb*(.55+.45*wn.y)*(t.z*.75+.25)); c=haze(c,vWP,.16);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const A = 640, Rn = 74, S = 8;
    for (let k = 0; k < S; k++) { const pos = [], idx = [], w = A / S;
      for (let r = 0; r <= Rn; r++) for (let a = 0; a <= w; a++) { const t = (k * w + a) / A * Math.PI * 2, rr = 1300 + 5550 * Math.pow(r / Rn, 1.25), x = Math.cos(t) * rr, z = Math.sin(t) * rr; pos.push(x, this.at(x, z) * this.ys - (r === Rn ? 900 : 0), z); }
      for (let r = 0; r < Rn; r++) for (let a = 0; a < w; a++) { const i = r * (w + 1) + a; idx.push(i, i + 1, i + w + 1, i + 1, i + w + 2, i + w + 1); }
      const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g2.setIndex(idx); this.mat.side = T.DoubleSide; const m = new T.Mesh(g2, this.mat); m.renderOrder = -5; this.group.add(m); }
  }
  at(x, z) { const n = this.n, u = clamp((x / this.W + 0.5) * n, 0, n - 2), v = clamp((z / this.W + 0.5) * n, 0, n - 2), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, o = j * n + i; return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b; }
  set(def) {
    this.group.rotation.y = def.spin; this.group.visible = def.haze !== 0 && def.hazeD < 0.003; this.mat.uniforms.uSunC.value.set(def.sunCol).multiplyScalar(def.sunI / Math.PI); this.mat.uniforms.uAmb.value.set(def.skyCol).multiplyScalar(def.hemiI / Math.PI);
    const s = new T.Vector3(...def.sun).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), -def.spin), N = 256, st = this.W / N; // sun shadows cast by the peaks
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let x = (i + 0.5) * st - this.W / 2, z = (j + 0.5) * st - this.W / 2, y = this.at(x, z) * this.ys + 8, v = 1; const hl = Math.hypot(s.x, s.z), dx = s.x / hl * st, dz = s.z / hl * st, dy = s.y / hl * st;
      for (let k = 1; k < 44; k++) { x += dx; z += dz; y += dy; if (y > 1750) break; const o = y - this.at(x, z) * this.ys; if (o < 0) { v = 0; break; } v = Math.min(v, o / (k * 5)); } this.sh[(j * N + i) * 4] = v * 255; }
    this.shT.needsUpdate = true;
  }
}

// --- the rider's own track, pressed into a scrolling height texture
export class Trail {
  constructor() {
    this.rt = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: false }); const t = this.rt.texture; t.wrapS = t.wrapT = T.RepeatWrapping; U.uTrail.value = t;
    this.scene = new T.Scene(); this.cam = new T.Camera(); const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('off', new T.InstancedBufferAttribute(new Float32Array([-1, -1, 0, -1, 1, -1, -1, 0, 0, 0, 1, 0, -1, 1, 0, 1, 1, 1]), 2)); g.instanceCount = 9;
    const mk = (frag, o) => { const m = new T.Mesh(g, new T.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, ...o, side: T.DoubleSide, uniforms: { a: { value: new T.Vector2() }, b: { value: new T.Vector2() }, w: { value: 0.3 }, e: { value: new T.Vector2() }, two: { value: 0 }, amt: { value: 1 } },
      vertexShader: `attribute vec2 off; uniform vec2 a,b; uniform float w; varying float vX; void main(){ vX=position.x; vec2 d=b-a; vec2 n=normalize(vec2(-d.y,d.x)); vec2 p=a+d*position.y+n*position.x*w; vec2 o=floor(a/${TRAIL}.); gl_Position=vec4((p/${TRAIL}.-o+off)*2.-1.,0.,1.); }`, fragmentShader: frag })); m.frustumCulled = false; this.scene.add(m); return m; };
    this.clr = mk('void main(){ gl_FragColor=vec4(0.,0.,0.,1.); }', { blending: T.NoBlending });
    this.pen = mk('varying float vX; uniform vec2 e; uniform float amt,two; void main(){ float x=mix(vX,(abs(vX)-.46)/.36,two), a=abs(x); float dig=smoothstep(.62,.45,a)*(.55+.45*smoothstep(-.5,.5,x*sign(e.x))*abs(e.x)); float r=smoothstep(.5,.68,a)*smoothstep(1.,.75,a)*(.5+.5*max(0.,-x*sign(e.x))*abs(e.x)+.2); gl_FragColor=vec4(dig*amt,r*amt,0.,1.); }', { blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    this.last = null;
  }
  update(r, p, on, w, lean, two = 0) {
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    if (!this.init) { this.init = 1; r.setClearColor(0, 1); r.clear(); }
    const c = this.clr.material.uniforms; c.a.value.set(p.x, p.z - 6); c.b.value.set(p.x, p.z - 11.5); c.w.value = TRAIL / 2; this.clr.visible = true;
    const u = this.pen.material.uniforms; this.pen.visible = !!(on && this.last && this.last.distanceTo(p) < 3 && this.last.distanceTo(p) > 0.001);
    if (this.pen.visible) { u.a.value.set(this.last.x, this.last.z); u.b.value.set(p.x, p.z).add(new T.Vector2(p.x - this.last.x, p.z - this.last.z).multiplyScalar(0.15)); u.w.value = w; u.e.value.set(lean, 0); u.two.value = two; }
    r.render(this.scene, this.cam); r.setRenderTarget(old); r.autoClear = ac; this.last = on ? (this.last || new T.Vector3()).copy(p) : null;
  }
}
