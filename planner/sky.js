// Live aurora: gently bends and shimmers the background picture. Falls back to the still image.
const Sky = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let gl, cv, prog, u = {}, tex = {}, size = [2240, 1400], on = true, raf = 0, last = 0, t0 = performance.now(), cur = null, ok = false, burst = 0;
  const VS = 'attribute vec2 p;varying vec2 q;void main(){q=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision mediump float;varying vec2 q;uniform sampler2D a,l;uniform float t,b;uniform vec2 r,o;
  float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){
    vec2 v=vec2(q.x,1.-q.y);v=(v-o)*r+o;
    float land=smoothstep(.02,.35,texture2D(l,v).r);
    float near=max(max(texture2D(l,v+vec2(0.,.035)).r,texture2D(l,v+vec2(.03,.0)).r),texture2D(l,v-vec2(.03,.0)).r);
    float sky=(1.-land);float m=sky*(1.-near*.85);
    vec2 w=vec2(n(vec2(v.x*3.+t*.11,v.y*2.-t*.05))-.5,n(vec2(v.x*2.-t*.07,v.y*3.+t*.09))-.5);
    vec2 s=v+w*.085*m; s.y=max(s.y,.002);
    vec3 base=texture2D(a,v).rgb; vec3 c=mix(texture2D(a,s).rgb,base,smoothstep(.01,.10,max(texture2D(l,s).r,texture2D(l,mix(v,s,1.35)).r)));
    float g=max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b); g=smoothstep(.18,.75,g);
    float ray=n(vec2((v.x*1.4-v.y*.75)*26.+w.x*5.,v.y*1.3-t*.22))*.6+n(vec2((v.x*1.4-v.y*.75)*60.,t*.3))*.4;
    float pulse=.92+.16*n(vec2(t*.22,v.x*2.));
    c*=mix(1.,pulse*(.80+.50*ray)*(1.+b*.7),g*sky);
    vec2 sg=floor(v*vec2(150.,94.));float st=h(sg);vec2 sp=(fract(v*vec2(150.,94.))-.5-(vec2(h(sg+3.),h(sg+7.))-.5)*.6);
    float tw=step(.985,st)*smoothstep(.13,.0,length(sp))*(.35+.65*sin(t*(1.+st*40.-39.)*1.6+st*900.)*.5+.3);
    c+=tw*sky*(1.-g)*.55*vec3(.9,.96,1.);
    float k=mod(t,17.)/1.1;if(k<1.){float sd=floor(t/17.);vec2 A=vec2(.55+.35*h(vec2(sd,1.)),.03+.15*h(vec2(sd,2.)));vec2 D=normalize(vec2(-.8,.42));vec2 P=A+D*k*.38;vec2 e=(v-P)*vec2(1.6,1.);vec2 d2=normalize(D*vec2(1.6,1.));float al=dot(e,-d2);float ac=abs(dot(e,vec2(-d2.y,d2.x)));c+=smoothstep(.0022,.0,ac)*smoothstep(.16,.0,al)*step(0.,al)*sin(k*3.14)*sky*.9;}
    gl_FragColor=vec4(mix(c,base,land),1.);
  }`;
  async function bmp(url) { const r = await fetch(url); if (!r.ok) throw 0; return createImageBitmap(await r.blob()); }
  function load(im) { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; }
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  async function init(canvas) {
    cv = canvas; gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return;
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    for (const k of ['a', 'l', 't', 'r', 'o', 'b']) u[k] = gl.getUniformLocation(prog, k);
    tex.land = load(await bmp('img/land.jpg')); ok = true; cv.addEventListener('webglcontextlost', () => { ok = false; cv.style.opacity = 0; });
  }
  const fit = () => { const k = Math.min(1, 1500 / innerWidth) * Math.min(devicePixelRatio, 1.5); cv.width = Math.max(2, innerWidth * k); cv.height = Math.max(2, innerHeight * k); };
  function draw(now) {
    raf = 0; if (!on || !ok || document.hidden || still.matches) return; raf = requestAnimationFrame(draw); if (now - last < 32 || !tex[cur]) return; last = now;
    burst *= .96; const W = innerWidth, H = innerHeight, sc = Math.max(W / size[0], H / size[1]), r = [W / (size[0] * sc), H / (size[1] * sc)];
    gl.viewport(0, 0, cv.width, cv.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[cur]); gl.uniform1i(u.a, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.land); gl.uniform1i(u.l, 1);
    gl.uniform1f(u.t, (now - t0) / 1000 + 3); gl.uniform1f(u.b, burst); gl.uniform2f(u.r, r[0], r[1]); gl.uniform2f(u.o, .5, .5); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.style.opacity = 1;
  }
  const kick = () => { if (!raf && ok) raf = requestAnimationFrame(draw); };
  let ready = null;
  async function theme(name) {
    try { ready = ready || init(document.getElementById('sky')).then(fit); await ready; if (!ok) return; if (!tex[name]) { gl.activeTexture(gl.TEXTURE0); const im = await bmp(`img/${name}.jpg`); gl.activeTexture(gl.TEXTURE0); tex[name] = load(im); } cur = name; kick(); } catch (e) { ok = false; }
  }
  addEventListener('resize', () => { if (ok) { fit(); kick(); } }); document.addEventListener('visibilitychange', kick); still.addEventListener('change', () => { if (still.matches && cv) cv.style.opacity = 0; else kick(); });
  return { theme, run(v) { on = v; if (v) kick(); }, flare() { burst = 1; } };
})();
