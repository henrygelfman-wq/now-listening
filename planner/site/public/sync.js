// Storage for the website: a copy on this device, a queue of unsent changes, and a server that every device shares.
(() => {
  const KEY = 'planner:v1', COLS = ['config', 'tasks', 'school', 'classes', 'goals', 'habits', 'days', 'workouts', 'film'], guest = !!window.PLANNER_GUEST;
  const blank = () => ({ u: '', rev: 0, docs: {}, q: {} });
  let st; try { st = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { st = blank(); }
  const subs = {}, js = JSON.stringify, copy = x => x == null ? null : JSON.parse(js(x)), obj = x => x && typeof x === 'object' && !Array.isArray(x);
  let n = 0, loaded = !!st.u || guest, state = 'start', pushing = false, pulling = null, last = 0, fails = 0, full = false, touch = Date.now(), epoch = 0;
  const save = () => { try { localStorage.setItem(KEY, js(st)); full = false; } catch { full = true; } };
  // Keep what changed here, take everything else from the other device.
  function merge(base, mine, theirs) {
    if (mine === null || theirs === null) return mine;
    const o = {}, b = obj(base) ? base : {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const m = js(mine[k]) !== js(b[k]), t = js(theirs[k]) !== js(b[k]);
      const v = m && t && obj(mine[k]) && obj(theirs[k]) ? merge(b[k], mine[k], theirs[k]) : m ? mine[k] : theirs[k];
      if (v !== undefined) o[k] = v;
    }
    return o;
  }
  const cur = p => st.q[p] ? st.q[p].v : st.docs[p] ? st.docs[p].d : null;
  const snap = c => { const ids = new Set([...Object.keys(st.docs), ...Object.keys(st.q)].filter(p => p.startsWith(c + '/'))); return { docs: [...ids].filter(p => cur(p) !== null).map(p => ({ id: p.slice(c.length + 1), data: () => copy(cur(p)) })), metadata: { fromCache: false } }; };
  const emit = cs => { if (loaded) for (const c of cs) (subs[c] || []).forEach(f => f(snap(c))); };
  const say = s => { state = s; bar(); dispatchEvent(new Event('planner-sync')); };
  function adopt(p, d, r) { const q = st.q[p]; st.docs[p] = { d, r }; if (q) { q.v = merge(q.b, q.v, d); q.b = d; q.n = ++n; } }
  async function call(path, opt = {}) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', redirect: 'manual', signal: c.signal, ...opt, headers: { 'x-planner': '1', ...(opt.body ? { 'content-type': 'application/json' } : {}) } });
      if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) throw { signin: 1 };
      if (r.status !== 200 && r.status !== 409) throw { status: r.status };
      if (!/json/.test(r.headers.get('content-type') || '')) throw { signin: 1 };
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const trouble = x => { fails++; say(x && x.signin ? 'signin' : navigator.onLine === false || !(x && x.status) ? 'offline' : 'error'); };
  function own(u) { if (st.u && st.u !== u) { st = blank(); epoch++; st.u = u; save(); emit(COLS); return false; } st.u = u; return true; }
  function pull() { return pulling || (pulling = (async () => {
    const ep = epoch;
    try {
      let r = await call('/api/data?since=' + st.rev); if (ep !== epoch) return;
      if (!own(r.u)) { r = await call('/api/data?since=0'); if (st.u !== r.u) return; }
      const hit = new Set(); for (const [p, d, v] of r.docs) if (!st.docs[p] || st.docs[p].r < v) { adopt(p, d, v); hit.add(p.split('/')[0]); }
      st.rev = Math.max(st.rev, r.rev); const first = !loaded; loaded = true; fails = 0; last = Date.now(); if (hit.size || first) save(); emit(first ? COLS : hit); say('ok');
    } catch (x) { trouble(x); } finally { pulling = null; }
    if (state === 'ok') push();
  })()); }
  async function push() {
    const ps = Object.keys(st.q).slice(0, 40); if (pushing || !st.u || !ps.length || state === 'signin') return; pushing = true; let again = false; const ep = epoch;
    const sent = ps.map(p => ({ p, v: copy(st.q[p].v), r: st.docs[p] ? st.docs[p].r : 0, n: st.q[p].n }));
    try {
      say('saving'); const r = await call('/api/data', { method: 'POST', body: js({ u: st.u, writes: sent.map(({ p, v, r }) => ({ p, v, r })) }) });
      if (ep !== epoch) return;
      if (r.wrong) { st.rev = 0; pushing = false; return void pull(); }
      const got = new Map(r.docs.map(x => [x[0], x])), hit = new Set();
      for (const s of sent) {
        const g = got.get(s.p), q = st.q[s.p]; if (!g) continue;
        if (g[2] === r.rev) { st.docs[s.p] = { d: s.v, r: r.rev }; if (q && q.n === s.n) delete st.q[s.p]; else if (q) q.b = s.v; }
        else { adopt(s.p, g[1], g[2]); hit.add(s.p.split('/')[0]); }
      }
      save(); emit(hit); fails = 0; last = Date.now(); again = Object.keys(st.q).length > 0; say(again ? 'saving' : 'ok');
    } catch (x) { trouble(x); } finally { pushing = false; }
    if (again) setTimeout(push, 60);
  }
  function write(p, v) { const q = st.q[p]; st.q[p] = { b: q ? q.b : copy(st.docs[p] ? st.docs[p].d : null), v: copy(v), n: ++n }; save(); emit([p.split('/')[0]]); clearTimeout(write.t); write.t = setTimeout(push, 250); if (full) throw { code: 'quota_exceeded' }; }
  const db = { doc: p => ({ set: async v => write(p, v), delete: async () => write(p, null) }), collection: c => ({ limit: () => ({ onSnapshot: f => { (subs[c] = subs[c] || []).push(f); if (loaded) f(snap(c)); } }) }) };

  // A small bar that only shows when something needs attention.
  const login = '/__auth/login?return=' + encodeURIComponent(location.pathname);
  function bar() {
    let b = document.getElementById('syncbar'); const w = Object.keys(st.q).length;
    if (!loaded) { const p = document.querySelector('#boot p'); if (p && state !== 'start') p.innerHTML = state === 'signin' ? `Sign in to open your planner.<br><br><a class="btn w" href="${login}">Sign in</a>` : state === 'offline' ? 'You’re offline. Connect once to load your planner.' : 'Your planner didn’t load. Trying again.'; const i = document.querySelector('#boot i'); if (i) i.hidden = state === 'signin'; return; }
    if (guest && document.getElementById('panel')) { const f = document.querySelector('.foot'); if (!f) return void (b && b.remove()); }
    const t = state === 'signin' ? `<span>${guest && !st.u ? 'Sign in to save your progress everywhere.' : 'Signed out. Changes stay on this device.'}</span><a class="btn s" href="${login}">Sign in</a>` : state === 'offline' && (w || fails > 1) ? `<span>Offline. ${w ? 'Your changes will sync when you reconnect.' : 'You can keep using it.'}</span>` : state === 'error' && fails > 2 ? '<span>Sync is having trouble. Your changes are safe on this device.</span>' : '';
    if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.id = 'syncbar'; b.setAttribute('role', 'status'); document.body.append(b); } if (b._t !== t) { b._t = t; b.innerHTML = t; }
  }

  addEventListener('planner-bar', bar);

  // Check often while the planner is in use, less when it sits idle or fails, never in the background.
  (function loop() { const wait = fails ? Math.min(60000, 4000 * 2 ** Math.min(fails, 4)) : Date.now() - touch > 180000 ? 30000 : 4000; setTimeout(async () => { if (!document.hidden) await pull(); loop(); }, wait); })();
  const now = () => { touch = Date.now(); if (!document.hidden) pull(); };
  addEventListener('online', now); addEventListener('offline', () => trouble()); addEventListener('focus', now); addEventListener('pageshow', now); document.addEventListener('visibilitychange', now);
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { const idle = Date.now() - touch > 180000; touch = Date.now(); if (idle) pull(); }, { passive: true });
  // Two tabs on one device share the saved copy.
  addEventListener('storage', e => { if (e.key !== KEY) return; if (!e.newValue) return location.reload(); try { const o = JSON.parse(e.newValue); if (o.u !== st.u) return location.reload(); st = o; for (const q of Object.values(st.q)) n = Math.max(n, q.n); emit(COLS); } catch { } });

  // Install, reminders and voice, from the browser itself.
  let ask = null; const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; dispatchEvent(new Event('planner-install')); });
  const desktop = {
    install: { state: async () => ask ? 'available' : 'none', request: async () => { if (!ask) return 'none'; ask.prompt(); const { outcome } = await ask.userChoice; ask = null; return outcome === 'accepted' ? 'installed' : 'dismissed'; } },
    permissions: { state: async () => 'Notification' in window ? Notification.permission : 'unavailable', request: async () => ({ notifications: await Notification.requestPermission() }) },
    notification: { show: async ({ body }) => { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) return r.showNotification('Planner', { body, icon: '/icons/192.png' }); new Notification('Planner', { body, icon: '/icons/192.png' }); } }
  };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function voice() {
    const h = {}; let r = null;
    return { onPartial: f => h.p = f, onFinal: f => h.f = f, onState: f => h.s = f, stop: async () => r && r.stop(), start: async () => { r = new SR(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.onresult = e => { let t = ''; for (const x of e.results) t += x[0].transcript; (e.results[e.results.length - 1].isFinal ? h.f : h.p)({ text: t }); }; r.onend = r.onerror = () => h.s({ state: 'idle' }); r.start(); h.s({ state: 'listening' }); } };
  }
  window.claude = { use: async k => k === 'db' ? db : k === 'desktop' ? desktop : k === 'dictation' && SR && navigator.standalone !== true ? voice() : null };
  window.PLANNER = {
    standalone, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    status: () => { const w = Object.keys(st.q).length; return state === 'ok' && !w ? 'Synced.' : state === 'signin' ? 'Signed out.' : w ? `${w} ${w === 1 ? 'change' : 'changes'} waiting to sync.` : state === 'offline' ? 'Offline.' : 'Syncing.'; },
    signout: async () => { await push(); if (Object.keys(st.q).length) return false; epoch++; localStorage.removeItem(KEY); try { for (const k of await caches.keys()) await caches.delete(k); } catch { } location.href = '/__auth/logout?return=%2F'; return true; }
  };
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { }));
  pull();
})();
