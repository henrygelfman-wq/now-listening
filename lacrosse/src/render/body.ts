// The people: joints, palette slots and the material that paints skin, cloth, plastic and steel.
// Shapes and fine relief come baked from tools/build_player.py; colours and patterns are painted here per figure.
import * as THREE from 'three';
import { PLAYER, type Skins } from './people';

/** Joints of the straight-limbed bind pose, in yards, facing +Z. +X is the player's left. */
export const J = PLAYER.J as Record<'pelvis' | 'chest' | 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle', number[]>;
export const LEN = { uArm: J.shoulder[1] - J.elbow[1], fArm: J.elbow[1] - J.wrist[1], thigh: J.hip[1] - J.knee[1], shin: J.knee[1] - J.ankle[1], foot: J.ankle[1] };
export const B = { pelvis: 0, chest: 1, head: 2, uaL: 3, faL: 4, haL: 5, uaR: 6, faR: 7, haR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14, shaft: 15, shead: 16 };
/** Seventeen driven bones plus fourteen half-turn joints that keep elbows, knees and shoulders full when they bend. */
export const NB = 31;
/** Per-figure colours, one texel each. */
export const PAL = { jersey: 0, trim: 1, shorts: 2, stripe: 3, helmet: 4, helmet2: 5, mask: 6, glove: 7, glove2: 8, skin: 9, sock: 10, shoe: 11, shaft: 12, plastic: 13, net: 14, dark: 15, num: 16, numOut: 17, arm: 18, leg: 19, hair: 20, pad: 21 };
export const NP = 22;
export const TEX_W = NB * 3 + NP + 2;

export function digitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 160; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1280, 160); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 148px "Graduate", "Rockwell", serif'; x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) { x.strokeStyle = '#0f0'; x.lineWidth = 26; x.strokeText(String(i), i * 128 + 64, 86, 96); x.fillStyle = '#f00'; x.fillText(String(i), i * 128 + 64, 86, 96); x.strokeStyle = '#f00'; x.lineWidth = 7; x.strokeText(String(i), i * 128 + 64, 86, 96); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}



/** Crest art for the helmets (left cell home, right cell away) and one row of surname per figure. */
export const NAME_ROWS = 32;
const v3 = (a: number[]) => `vec3(${a.map(n => n.toFixed(5)).join(',')})`, sub = (a: number[], b: number[]) => a.map((n, i) => n - b[i]), unit = (a: number[]) => { const l = Math.hypot(...a); return a.map(n => n / l); };
const RS = PLAYER.rest, SH = RS.shL, SD = unit(sub(RS.elL, RS.shL)), HP = RS.hipL;

const VERT_HEAD = /* glsl */`
uniform highp sampler2D uData; attribute vec4 aBone; attribute vec4 aW; attribute vec4 aRest; attribute vec2 aUv; attribute float aInst;
flat varying int vRow; flat varying int vPart; varying vec3 vP; varying vec2 vU; varying float vAO; flat varying vec4 vMisc; flat varying vec4 vMisc2; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
mat4 boneAt(float b){ int y=int(aInst+.5); int x=int(b+.5)*3; vec4 r0=texelFetch(uData,ivec2(x,y),0),r1=texelFetch(uData,ivec2(x+1,y),0),r2=texelFetch(uData,ivec2(x+2,y),0); return mat4(r0.x,r1.x,r2.x,0., r0.y,r1.y,r2.y,0., r0.z,r1.z,r2.z,0., r0.w,r1.w,r2.w,1.); }
mat4 skinMat(){ mat4 m=boneAt(aBone.x)*aW.x; if(aW.y>0.) m+=boneAt(aBone.y)*aW.y; if(aW.z>0.) m+=boneAt(aBone.z)*aW.z; if(aW.w>0.) m+=boneAt(aBone.w)*aW.w; return m; }
`;
const S1 = (1 / 12000).toFixed(9);
const SWAY = /* glsl */`
 vP=aRest.xyz*${S1}; vU=aUv/65000.; vPart=int(aRest.w+.5); vRow=int(aInst+.5); vMisc=texelFetch(uData, ivec2(${NB * 3 + NP}, vRow),0); vMisc2=texelFetch(uData, ivec2(${NB * 3 + NP + 1}, vRow),0);
 { float loose = (vPart==0||vPart==22) ? smoothstep(1.32,.93,vP.y)*step(abs(vP.x),.26) + .5*smoothstep(.12,.23,dot(vec3(abs(vP.x),vP.yz)-${v3(SH)},${v3(SD)}))*step(.26,abs(vP.x)) : vPart==1 ? smoothstep(.92,.61,vP.y) : (vPart==14&&vMisc.y<.5) ? 1.4*smoothstep(1.73,1.62,vP.y) : 0.; float ph = vP.x*17. + vP.z*13. + vP.y*9.; transformed += (vMisc2.xyz * (1. + .35*sin(ph + vMisc2.w*11.)) + vec3(sin(vMisc2.w*13.+ph), 0., cos(vMisc2.w*15.+ph*1.2)) * .16 * length(vMisc2.xyz)) * loose; }
`;
const FRAG_HEAD = /* glsl */`
uniform highp sampler2D uData; uniform sampler2D uDigits, uCrest, uNames, uNoise, uNorm, uAO, uSk0, uSk1, uSk2; uniform vec3 uRim; uniform float uSnow; uniform float uWet; flat varying int vRow; flat varying int vPart; varying vec3 vP; varying vec2 vU; varying float vAO; flat varying vec4 vMisc; flat varying vec4 vMisc2; varying vec3 vM0; varying vec3 vM1; varying vec3 vM2;
vec4 pal4(int p){ return texelFetch(uData, ivec2(${NB * 3}+p, vRow), 0); }
vec3 pal(int p){ return pal4(p).rgb; }
float gLod=0.;
vec2 digit(float d, vec2 uv){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec2(0.); return textureLod(uDigits, vec2((d+.03+uv.x*.94)/10., uv.y), gLod).rg; }
vec2 number(float n, vec2 q){ if (n<10.) return digit(n, vec2((q.x-.5)*1.34+.5, q.y)); float t=floor(n/10.), o=n-t*10.; return max(digit(t, vec2((q.x-.28)*1.53+.5,q.y)), digit(o, vec2((q.x-.72)*1.53+.5,q.y))); }
float band(float v, float a, float b){ float w=fwidth(v)*.7+1e-5; return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v)); }
float edge(float v){ float w=fwidth(v)*.7+1e-5; return smoothstep(-w,w,v); }
vec3 photo(){ float k=pal4(${PAL.skin}).a; vec2 dx=dFdx(vU), dy=dFdy(vU); return k<.5 ? textureGrad(uSk0,vU,dx,dy).rgb : k<1.5 ? textureGrad(uSk1,vU,dx,dy).rgb : textureGrad(uSk2,vU,dx,dy).rgb; }
struct Srf { vec3 c; float r; float m; float h; float sheen; float ao; float skin; float coat; };
Srf paint() {
  Srf s; s.c=vec3(.5); s.r=.8; s.m=0.; s.h=0.; s.sheen=0.; s.ao=1.; s.skin=0.; s.coat=0.; vec3 P=vP; float ax=abs(P.x); float px=length(fwidth(P)); vec3 A=vec3(ax,P.yz); float kind=vMisc.y;
  if (vPart==0 || vPart==22) { // jersey, or a staff shirt
    vec3 J=pal(${PAL.jersey}), T=pal(${PAL.trim}), O=pal(${PAL.numOut}); s.c=J; s.r=.74; s.sheen=1.; float knit=1.-smoothstep(.0010,.0028,px); vec3 rel=A-${v3(SH)}; float t=dot(rel,${v3(SD)}); float off=length(rel-${v3(SD)}*t); float sl=step(.035,t)*step(off,.128)*step(.2,ax); float body=1.-sl; float zc=P.z-.008; bool front=P.z>.02; gLod=max(0.,log2(px*110./.2)); float nl=max(0.,log2(px*512./.27));
    // A pinhole mesh knit that fades out before it can shimmer.
    vec2 k=(sl>.5?vec2(atan(dot(rel,vec3(0.,0.,1.)),dot(rel,vec3(.74,.65,0.)))*.10,t):vec2(P.x+(front?0.:.003),P.y))*250.; vec2 kf=vec2(fract(k.x+.5*step(.5,fract(k.y*.5))),fract(k.y))-.5; float hole=(1.-smoothstep(.16,.30,length(kf)))*knit; s.h-=hole*.0008; s.c*=1.-.30*hole;
    float neck = .088-length(vec2(P.x,(P.z-.004)*.95)) + clamp((P.z-.03)/.05,0.,1.)*clamp((P.y-1.52-1.1*ax)*.9,-.2,.2); float col=mix(-.2,neck,smoothstep(1.42,1.46,P.y)); int cut=int(fract(vMisc.x+.001)*10.);
    if (kind>.5 && kind<1.5) { s.c=mix(vec3(.86),vec3(.018),band(fract((sl>.5?t:P.x)*12.2+.25),.0,.5)); s.r=.7; s.c=mix(s.c,vec3(.018),edge(col+.022)); }
    else if (kind>1.5) { s.c=mix(s.c,T,edge(col+.024)*.95); s.c=mix(s.c,T,sl*band(t,.186,.20)); if (front && ax<.013 && P.y>1.42) { s.c=mix(s.c,T,.7); } s.h-=.0010*band(ax,.0125,.0140)*step(1.42,P.y)*float(front); if (front) { vec2 q=vec2((P.x-.095)/.07+.5,(P.y-1.42)/.07+.5); if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 g=textureLod(uCrest, vec2((q.x+vMisc.w)*.5,q.y), max(0.,log2(px*256./.075))); s.c=mix(s.c,g.rgb,g.a); s.h+=g.a*.0008; } } }
    else {
      float w=.030+.014*smoothstep(1.3,1.0,P.y), sd=body*step(P.y,1.40)*step(.10,ax); if (cut!=2) { s.c=mix(s.c,T,band(zc,-w,w)*sd); s.c=mix(s.c,O,(band(zc,w+.004,w+.009)+band(zc,-w-.009,-w-.004))*sd*.9); }
      if (cut==1) { float yk=P.y-(1.575-ax*.10-(front?.025:.0)); s.c=mix(s.c,T,edge(yk)*body); s.h-=.0012*band(yk,-.0014,.0014)*body; }
      if (cut==2) { s.c=mix(s.c,T,(band(P.y,1.12,1.16)+band(P.y,1.08,1.105))*body); s.c=mix(s.c,O,(band(P.y,1.109,1.114)+band(P.y,1.164,1.169))*body*.9); }
      if (cut==3) { s.c=mix(s.c,T,band(P.y,1.500,1.522)*body*step(.13,ax)*float(front)); s.c=mix(s.c,O,band(P.y,1.490,1.496)*body*step(.13,ax)*float(front)); }
      if (cut==0 || cut==3) s.c=mix(s.c,T,band(t+rel.y*.12,-.03,.022)*step(.11,ax)*step(1.5,P.y));
      s.c=mix(s.c,T,edge(col+.0135)); s.h-=.0010*band(col,-.0150,-.0132);
      if (cut==2) s.c=mix(s.c,T,sl*(band(t,.150,.170)+band(t,.180,.192))); else { s.c=mix(s.c,T,sl*band(t,.196,.40)); s.c=mix(s.c,O,sl*band(t,.187,.192)); } s.h-=.0010*sl*band(t,.1935,.1955); s.h-=.0012*band(P.y,.9225,.9245)*body;
      if (vMisc.x>-.5 && sl<.5) { vec2 q = front ? vec2(P.x/.200+.5,(P.y-1.285)/.165) : vec2(-P.x/.250+.5,(P.y-1.205)/.225); if (q.x>-.3&&q.x<1.3&&q.y>-.05&&q.y<1.05) { vec2 n=number(floor(vMisc.x+.001),q); float a=smoothstep(.3,.55,n.g); s.c=mix(s.c,O,a); s.c=mix(s.c,pal(${PAL.num}),smoothstep(.4,.6,n.r)); float tw=sin((P.x+P.y)*1900.)*knit; s.h=mix(s.h,.0007+.00010*tw,a); s.r=mix(s.r,.56,a); s.sheen*=1.-a*.6; }
        if (!front) { vec2 w2=vec2(-P.x/.27+.5,(P.y-1.460)/.051); if (w2.x>0.&&w2.x<1.&&w2.y>0.&&w2.y<1.) { float n=textureLod(uNames, vec2(w2.x,1.-(float(vRow)+1.-w2.y)/${NAME_ROWS}.), nl).r; float a=smoothstep(.35,.6,n); s.c=mix(s.c,pal(${PAL.num}),a); s.h=mix(s.h,.0006,a); } } } }
  } else if (vPart==1) { vec3 T=pal(${PAL.stripe}), O=pal(${PAL.numOut}); s.c=pal(${PAL.shorts}); s.r=.66; s.sheen=1.; float knit=1.-smoothstep(.0010,.0026,px); vec2 k=P.xy*260.; vec2 kf=vec2(fract(k.x+.5*step(.5,fract(k.y*.5))),fract(k.y))-.5; float hole=(1.-smoothstep(.12,.26,length(kf)))*knit; s.h-=hole*.0006; s.c*=1.-.22*hole;
    float an=atan(ax-${(HP[0] + 0.02).toFixed(4)},P.z-.01), side=step(${(HP[0] + 0.02).toFixed(4)},ax); s.c=mix(s.c,T,band(an,1.22,1.92)*side); s.c=mix(s.c,O,(band(an,1.13,1.19)+band(an,1.95,2.01))*side*.9); s.c=mix(s.c,T,band(P.y,.5,.632)); s.h-=.0013*band(P.y,.6315,.6335); if (P.z>.02 && P.x>0.) { vec2 q=vec2((P.x-.155)/.085+.5,(P.y-.715)/.085+.5); if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=textureLod(uCrest, vec2((q.x+vMisc.w)*.5,q.y), max(0.,log2(px*256./.075))); s.c=mix(s.c,t.rgb,t.a); s.h+=t.a*.0006; } }
  } else if (vPart==15) { s.c=pal(${PAL.shorts}); s.r=.82; s.sheen=.6; float tw=1.-smoothstep(.0008,.0022,px); s.h+=.00022*tw*sin((P.x+P.y)*1500.); s.c*=1.-.10*tw*(.5+.5*sin((P.x+P.y)*1500.)); s.h-=.0014*band(abs(P.z),.0,.0018)*step(.12,ax); s.c=mix(s.c,vec3(.035,.025,.02),band(P.y,1.045,1.075)*step(.5,kind)); s.h-=.001*band(ax,.0,.0016)*step(.93,P.y)*step(0.,P.z);
  } else if (vPart==2) { // silver flake under clear coat
    s.c=pal(${PAL.helmet}); s.m=.82; s.r=.34; s.coat=1.; vec3 H=pal(${PAL.helmet2}); gLod=max(0.,log2(px*110./.046)); vec3 on=texture2D(uNorm,vU).xyz*2.-1.; float inn=smoothstep(.05,-.15,dot(on,normalize(P-vec3(0.,1.79,.045)))); s.c*=.94+.12*texture2D(uNoise,P.xy*11.+P.z*7.).g;
    float st=band(ax,-.1,.0125)*step(1.868,P.y); s.c=mix(s.c,H,st); s.m*=1.-st*.85; s.r=mix(s.r,.2,st);
    if (P.z>-.10 && P.z<.12 && ax>.08) { vec2 q=vec2((P.x>0.?-1.:1.)*(P.z+.022)/.066+.5,(P.y-1.800)/.066+.5); if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=textureLod(uCrest, vec2((q.x+vMisc.w)*.5,q.y), max(0.,log2(px*256./.075))); s.c=mix(s.c,t.rgb,t.a); s.m*=1.-t.a; s.r=mix(s.r,.25,t.a); } }
    if (P.z<-.085 && ax<.055) { vec2 q=vec2(-P.x/.075+.5,(P.y-1.835)/.046+.5); if (q.x>-.1&&q.x<1.1&&q.y>0.&&q.y<1.) { vec2 n=number(floor(vMisc.x+.001),q); s.c=mix(s.c,H,smoothstep(.4,.6,n.r)); s.m*=1.-smoothstep(.4,.6,n.r); } }
    s.c=mix(s.c,vec3(.02),inn); s.m*=1.-inn; s.r=mix(s.r,.9,inn); s.coat*=1.-inn;
  } else if (vPart==3) { s.c=pal(${PAL.helmet2}); s.r=.30; s.coat=.6; }
  else if (vPart==4) { s.c=pal(${PAL.mask}); s.r=.22; s.m=.95; }
  else if (vPart==19) { s.c=vec3(.022); s.r=.95; }
  else if (vPart==20) { s.c=vec3(.62); s.r=.85; s.h+=.0004*sin(P.y*1500.)*(1.-smoothstep(.0008,.002,px)); s.c=mix(s.c,vec3(.03),band(P.z,.10,.122)); }
  else if (vPart==5) { vec3 G=pal(${PAL.glove}), D=pal(${PAL.glove2}); float y=P.y-${J.wrist[1].toFixed(4)}, x=ax-${J.wrist[0].toFixed(4)}, z=P.z, yy=y-.010*cos(atan(x,z)); s.c=G; s.r=.58; s.sheen=.5; float n=1.-smoothstep(.0010,.0026,px); bool palm = y<.004 && z<.004+.35*max(0.,-y-.09) && x>-.036; if (palm) { s.c=D*.62; s.r=.9; s.sheen=.2; } else { s.c=mix(s.c,D,band(yy,.0335,.0650)); s.c=mix(s.c,D,band(y,-.0218,.02)*step(.01,z)*step(abs(x),.047)*step(y,.013)); s.c=mix(s.c,D,step(y,-.0905)*step(x,.05)); s.h+=.00025*n*sin(P.x*1700.)*sin(P.y*1700.); } s.c*=.93+.14*texture2D(uNoise,P.xy*4.+z).r; }
  else if (vPart==6 || vPart==7 || vPart==9) { vec3 K=photo()*pal(${PAL.skin}); s.c=K; s.r=.46; s.skin=1.; float n=1.-smoothstep(.0007,.0018,px); s.h+=(texture2D(uNoise,P.xy*22.+P.z*13.).b-.5)*.00042*n; s.r+=.16*(texture2D(uNoise,P.xy*3.+P.z).r-.5);
    if (vPart==6) { if (kind<.5 && (abs(kind-.1)<.04||abs(kind-.3)<.04)) { float e=length(vec2((ax-.036)/.021,(P.y-1.7765+.10*(ax-.03))/.0052)); s.c=mix(s.c,vec3(.018),(1.-smoothstep(.85,1.1,e))*step(.1,P.z)*.92); s.r=mix(s.r,.8,1.-smoothstep(.85,1.1,e)); } s.r-=.10*smoothstep(.12,.17,P.z); }
    vec4 C = vPart==7 ? pal4(${PAL.arm}) : pal4(${PAL.leg}); bool worn = C.a>.5 && (vPart==7 || vPart==9); if (vPart==7 && kind>.5) worn=false; if (worn) { s.c=C.rgb; s.r=.62; s.sheen=.8; s.skin=0.; s.h=.00015*n*sin(P.y*2600.); } }
  else if (vPart==21) { s.c=photo(); s.r=.07; s.coat=1.; }
  else if (vPart==8) { s.c=pal(${PAL.pad}); s.r=.6; s.sheen=.5; float n=1.-smoothstep(.0010,.0026,px); s.h+=.0002*n*sin(P.x*1500.)*sin(P.y*1500.); s.c=mix(s.c,pal(${PAL.trim}),band(P.y,${(J.elbow[1] - 0.007).toFixed(4)},${(J.elbow[1] + 0.007).toFixed(4)})*step(P.z,-.045)); }
  else if (vPart==18) { if (P.y>.408) discard; s.c=pal(${PAL.sock}); s.r=.88; s.sheen=.9; vec3 T=pal(${PAL.stripe}); float y=P.y; s.c=mix(s.c,T,band(y,.352,.368)+band(y,.324,.340)); float n=1.-smoothstep(.0010,.0024,px); s.h+=.0003*n*sin(P.x*1300.)*sin(P.y*1300.); s.h-=.0012*band(y,.3895,.3915); s.c*=.95+.1*texture2D(uNoise,P.xy*5.).g; }
  else if (vPart==10) { s.c=pal(${PAL.shoe}); s.r=.42; s.coat=.25; vec3 C=pal(${PAL.stripe}); float z=P.z, x=ax-${J.ankle[0].toFixed(4)}; float n=1.-smoothstep(.0010,.0026,px); s.h+=.00018*n*sin(z*1700.)*sin(P.y*1700.); float sw=P.y-(.034+max(0.,z-.02)*.06+.42*max(0.,.055-z)*step(-.03,z)); if (kind<.5) { float a=band(sw,-.0085+z*.05,.0085-z*.05)*band(z,-.035,.115)*step(.026,abs(x-.004)); s.c=mix(s.c,C,a); } s.c=mix(s.c,C,step(z,-.052)*step(.055,P.y)*.9); float sole=1.-edge(P.y-(.0290+.016*pow(smoothstep(.72,1.05,(z+.062)/.27),1.4))); s.c=mix(s.c,kind<.5?vec3(.82):vec3(.88),sole); s.c=mix(s.c,vec3(.05),band(P.y,-.1,.0135)*step(kind,.5)); s.c*=1.-.35*texture2D(uNoise,P.xz*7.).g*smoothstep(.05,.0,P.y); }
  else if (vPart==11) { s.c=pal(${PAL.shaft}); s.r=.32; s.m=pal4(${PAL.shaft}).a; float y=P.y, a=atan(P.x,P.z); vec4 G=pal4(${PAL.net}); float tape=fract(G.a)*.6; if (y<.014) { s.c=vec3(.03); s.m=0.; s.r=.8; } else if (y<tape) { float c=floor(G.a); s.c=c<.5?vec3(.86):c<1.5?vec3(.025):pal(${PAL.trim}); s.m=0.; s.r=.92; float w=sin(y*330.+a); s.h+=.0007*w; s.c*=.80+.20*smoothstep(-.7,.3,w); } else if (y<.97) { float d=band(y,.46,.62)*step(.2,cos(a)); s.c=mix(s.c,mix(vec3(.92),pal(${PAL.trim}),.4),d*band(fract(y*38.+a*.3),.0,.55)); } }
  else if (vPart==12) { vec4 H=pal4(${PAL.plastic}); s.c=H.rgb; s.r=.38; s.coat=.3; if (H.a>.5 && H.a<1.5) s.c=mix(s.c,pal(${PAL.trim}),smoothstep(.12,.34,P.y)); else if (H.a>1.5) s.c=mix(s.c,vec3(.025),smoothstep(.17,.03,P.y)); if (P.y<-.055) { s.c=vec3(.86); s.r=.9; s.h+=.0006*sin(P.y*900.); } }
  else if (vPart==13) { vec2 w0=(vU*65000.-20000.)/40000.; vec2 q=vec2(w0.x+w0.y,w0.x-w0.y)/.0255; vec2 f=fwidth(q); vec2 d=.5-abs(fract(q)-.5); vec2 l=1.-smoothstep(.1-f*.5,.1+f*.8,d); float a=max(l.x,l.y); float sh=0.; int ns=2+int(mod(floor(vMisc.x+.001),3.)); for (int i=0;i<4;i++) if (i<ns) sh=max(sh,1.-smoothstep(.0021,.0021+fwidth(w0.y),abs(w0.y-.300+float(i)*.024-w0.x*w0.x*(1.2+.5*float(i))))); a=max(a,sh); float far_=clamp((max(f.x,f.y)-.3)*2.,0.,1.); float dz=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if (mix(a,.30+.7*sh,far_) < mix(.5,dz,far_)) discard; s.c=mix(pal(${PAL.net}),pal(${PAL.trim}),sh*step(1.,mod(vMisc.x,2.))); s.r=.92; s.h+=.0004*sin(q.x*30.)*(1.-far_); }
  else if (vPart==14) { if (kind<.5&&kind>.15) discard; float g=texture2D(uNoise,vec2(atan(P.x,.09-P.z)*3.,P.y*.9)).g; s.c=pal(${PAL.hair})*(.55+.9*g); s.r=.48; float a=atan(P.x,.06-P.z); s.h+=.0007*sin(a*150.+sin(P.y*60.)*3.)*(1.-smoothstep(.001,.003,px)); }
  else if (vPart==16) { if (kind>2.5 && P.z>.118) discard; s.c=pal(${PAL.helmet}); s.r=.86; s.sheen=.7; float n=1.-smoothstep(.0010,.0024,px); s.h+=.0002*n*sin((P.x+P.y)*1700.); if (P.y>1.86 && P.z>.1) { vec2 q=vec2(P.x/.070+.5,(P.y-1.905)/.066+.5); if (kind>1.5 && kind<2.5 && q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=textureLod(uCrest, vec2((q.x+vMisc.w)*.5,q.y), max(0.,log2(px*256./.075))); s.c=mix(s.c,t.rgb,t.a); s.h+=t.a*.001; } } if (kind<1.5) s.c=mix(s.c,vec3(.85),band(abs(atan(P.x,P.z-.05)*3.),.5,.58)*step(1.86,P.y)); }
  if (uSnow>0.) { float n=texture2D(uNoise,P.xz*5.+P.y).r; s.c=mix(s.c,vec3(.9,.94,1.),uSnow*smoothstep(.55,.65,n)*step(1.5,P.y)*step(float(vPart),10.)*.7); }
  if (uWet>0. && s.sheen>.3) { s.c*=1.-.35*uWet; s.r=mix(s.r,.42,uWet*.7); } else s.r=mix(s.r,s.r*.6,uWet*.6);
  return s;
}
`;
export interface BodyMat { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; rim: { value: THREE.Color }; snow: { value: number }; wet: { value: number } }
export function bodyMaterial(data: THREE.DataTexture, digits: THREE.Texture, crest: THREE.Texture, names: THREE.Texture, noise: THREE.Texture, maps: Skins, share?: BodyMat): BodyMat {
  const rim = share?.rim ?? { value: new THREE.Color(0.35, 0.4, 0.5) }, snow = share?.snow ?? { value: 0 }, wet = share?.wet ?? { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 1 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uData: { value: data }, uDigits: { value: digits }, uCrest: { value: crest }, uNames: { value: names }, uNoise: { value: noise }, uNorm: { value: maps.n }, uAO: { value: maps.ao }, uSk0: { value: maps.skin[0] }, uSk1: { value: maps.skin[1] }, uSk2: { value: maps.skin[2] }, uRim: rim, uSnow: snow, uWet: wet });
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', `mat4 bm = skinMat(); vec3 objectNormal = normalize(mat3(bm)*normal); mat3 vm = mat3(viewMatrix)*mat3(bm); vM0=vm[0]; vM1=vm[1]; vM2=vm[2];`).replace('#include <begin_vertex>', `vec3 transformed = (bm*vec4(position.xyz*${S1},1.)).xyz; vAO=1.; ${SWAY}`);
    // Layers: what is worn underneath is drawn a little deeper, so a raised knee never shows shorts through the shirt.
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 { float under = vPart==1 ? .055*smoothstep(.80,.88,vP.y) : vPart==15 ? .05*smoothstep(.85,.92,vP.y) : vPart==9 ? .045 : vPart==7 ? .03 : vPart==18 ? .008*step(vP.y,.16) : vPart==6 ? .02*step(vP.y,1.66) : 0.; if (under > 0.) { vec4 q = projectionMatrix*vec4(mvPosition.xy, mvPosition.z-under, 1.); gl_Position.z = q.z/q.w*gl_Position.w; } }`);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <color_fragment>', 'Srf sf = paint(); diffuseColor.rgb = sf.c; bool baked = vU.x<1.004; float bao = baked ? texture2D(uAO,vU).r : .8;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sf.r;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sf.m;')
      .replace('#include <normal_fragment_maps>', `if (baked && vPart!=11 && vPart!=12 && vPart!=13 && vPart!=21) { vec3 tn=texture2D(uNorm,vU).xyz*2.-1.; normal=normalize(vM0*tn.x+vM1*tn.y+vM2*tn.z)*(gl_FrontFacing?1.:-1.); }
        { vec3 vp=-vViewPosition, sx=dFdx(vp), sy=dFdy(vp); vec2 dh=vec2(dFdx(sf.h),dFdy(sf.h)); vec3 R1=cross(sy,normal), R2=cross(normal,sx); float dt=dot(sx,R1); vec3 g=sign(dt)*(dh.x*R1+dh.y*R2); normal=normalize(abs(dt)*normal-g); }`)
      .replace('#include <aomap_fragment>', `float ao = bao*sf.ao; float aoD=mix(ao,1.,sf.skin*.15); reflectedLight.indirectDiffuse *= mix(vec3(aoD),pow(vec3(aoD),vec3(.55,.9,1.)),sf.skin); reflectedLight.directDiffuse *= .45+.55*aoD; reflectedLight.indirectSpecular *= ao*ao; reflectedLight.directSpecular *= ao;`)
      .replace('#include <opaque_fragment>', `float nv = saturate(dot(normal, normalize(vViewPosition))), rf = pow(1.-nv, 4.); outgoingLight += uRim*rf*ao*(.05+.40*sf.c)*(.15+.85*sf.sheen);
        if (sf.skin>.5) { float lum=dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.33))/max(.05,dot(sf.c,vec3(.33))); outgoingLight += sf.c*vec3(.42,.10,.045)*(1.-smoothstep(.0,.9,lum))*lum*.9*ao; }
        if (vMisc.z>.01) outgoingLight += vec3(1.,.95,.7)*vMisc.z*pow(1.-nv,3.)*1.2;\n#include <opaque_fragment>`);
    // A second, sharp reflection for lacquered plastic and wet eyes.
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      if (sf.coat>.01) { float fr=.04+.96*pow(1.-saturate(dot(normal,geometryViewDir)),5.); reflectedLight.indirectSpecular += getIBLRadiance(geometryViewDir, normal, .08)*fr*sf.coat; }
      #endif`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => { s.uniforms.uData = { value: data }; s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `mat4 bm = skinMat(); vec3 transformed = (bm*vec4(position.xyz*${S1},1.)).xyz; ${SWAY}`); };
  return { mat, depth, rim, snow, wet };
}
