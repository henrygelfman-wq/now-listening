// Dates, natural-language parsing, exercise library and grade math. No DOM in this file.
const P = (() => {
  const pad = n => String(n).padStart(2, '0');
  const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
  const diff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const dow = s => pd(s).getDay();
  const monday = s => addD(s, -((dow(s) + 6) % 7));
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const wd = s => DAYS[dow(s)].slice(0, 3);
  const md = s => { const d = pd(s); return `${MON[d.getMonth()].slice(0, 3)} ${d.getDate()}`; };
  const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hm = n => `${pad(Math.floor(n / 60) % 24)}:${pad(n % 60)}`;
  const t12 = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  function rel(s, today) {
    const n = diff(today, s);
    if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
    if (n > 1 && n < 7) return DAYS[dow(s)];
    return `${wd(s)}, ${md(s)}`;
  }

  // US holidays that change a student's week
  function holiday(s) {
    const d = pd(s), y = d.getFullYear(), m = d.getMonth() + 1, k = d.getDate(), w = d.getDay(), nth = Math.ceil(k / 7);
    if (m === 1 && k === 1) return "New Year's Day"; if (m === 7 && k === 4) return 'Independence Day';
    if (m === 12 && k === 25) return 'Christmas'; if (m === 10 && k === 31) return 'Halloween'; if (m === 2 && k === 14) return "Valentine's Day";
    if (m === 1 && w === 1 && nth === 3) return 'MLK Day'; if (m === 2 && w === 1 && nth === 3) return "Presidents' Day";
    if (m === 5 && w === 1 && k > 24) return 'Memorial Day'; if (m === 9 && w === 1 && nth === 1) return 'Labor Day';
    if (m === 11 && w === 4 && nth === 4) return 'Thanksgiving';
    return '';
  }

  const WDX = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
  const WDR = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday|tues|thurs|thur|tue|thu|fri';
  const MR = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

  // Pull a date out of text. Returns {text, date, repeat}
  function takeDate(text, today) {
    let date = null, repeat = null, hit = false;
    const cut = (re, f) => { if (hit) return; const m = text.match(re); if (!m) return; const r = f(m); if (r === false) return; hit = true; text = text.replace(m[0], ' '); };
    const next = (w, nx) => nx ? addD(monday(today), 7 + (w + 6) % 7) : addD(today, ((w - dow(today) + 7) % 7) || 7);
    cut(/\b(?:every|each)\s+(day|weekday|school day|(?:(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?s?(?:\s*(?:,|and|&|\/)\s*)?)+)\b/i, m => {
      const v = m[1].toLowerCase();
      if (v === 'day') repeat = [0, 1, 2, 3, 4, 5, 6];
      else if (v === 'weekday' || v === 'school day') repeat = [1, 2, 3, 4, 5];
      else repeat = [...new Set((v.match(/sun|mon|tue|wed|thu|fri|sat/g) || []).map(x => WDX[x]))];
      let d = today; while (!repeat.includes(dow(d))) d = addD(d, 1); date = d;
    });
    cut(/\b(?:the )?day after tomorrow\b/i, () => { date = addD(today, 2); });
    cut(/\b(?:tomorrow|tmrw|tmr|tmw)\b/i, () => { date = addD(today, 1); });
    cut(/\btoday\b/i, () => { date = today; });
    if (/\btonight\b/i.test(text)) { if (!hit) { date = today; hit = true; } }
    cut(/\bin (\d+|a|two|three) (day|week)s?\b/i, m => { const n = { a: 1, two: 2, three: 3 }[m[1].toLowerCase()] || +m[1]; date = addD(today, n * (/week/i.test(m[2]) ? 7 : 1)); });
    cut(/\b(?:this|on the) weekend\b/i, () => { date = [0, 6].includes(dow(today)) ? today : addD(monday(today), 5); });
    cut(/\bnext week\b/i, () => { date = addD(monday(today), 7); });
    cut(new RegExp(`\\b(?:(?:on|by|due|this)\\s+)*(next\\s+)?(${WDR})\\b`, 'i'), m => { date = next(WDX[m[2].toLowerCase()], m[1]); });
    cut(/\b(?:on|by|due|this|(next))\s+(sun|mon|wed|sat)\b/i, m => { date = next(WDX[m[2].toLowerCase()], m[1]); });
    cut(new RegExp(`\\b(?:on\\s+)?(${MR})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)`, 'i'), m => {
      const mo = MON.findIndex(x => x.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3))); if (+m[2] < 1 || +m[2] > 31) return false;
      const y = pd(today).getFullYear(); date = ds(new Date(y, mo, +m[2], 12)); if (diff(today, date) < -30) date = ds(new Date(y + 1, mo, +m[2], 12));
    });
    cut(/\b(?:on\s+)?(\d{1,2})\/(\d{1,2})\b/, m => {
      if (+m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return false;
      const y = pd(today).getFullYear(); date = ds(new Date(y, m[1] - 1, +m[2], 12)); if (diff(today, date) < -30) date = ds(new Date(y + 1, m[1] - 1, +m[2], 12));
    });
    return { text, date, repeat };
  }

  // Pull a time out of text. Returns {text, h, m, ap, dur}
  function takeTime(text) {
    let r = null; const no = '(?!\\s*(?:oz|lbs?|min|mi\\b|miles?|pages?|reps?|sets?|%|x\\b|\\d|people|percent|days?|weeks?))';
    const ap = s => s ? s[0].toLowerCase() : '';
    const cut = (re, f) => { if (r) return; const m = text.match(re); if (!m) return; const v = f(m); if (!v || v.h > 23 || v.m > 59) return; r = v; text = text.replace(m[0], ' '); };
    cut(new RegExp(`\\b(from |at |@ ?)?(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?\\s*(?:-|–|to|until|till)\\s*(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?\\b${no}`, 'i'), m => {
      if (!(m[1] || m[3] || m[4] || m[6] || m[7])) return null;
      const a = ap(m[4]) || ap(m[7]); let s = (+m[2] % 12) * 60 + +(m[3] || 0), e = (+m[5] % 12) * 60 + +(m[6] || 0);
      let dur = e - s; if (dur <= 0) dur += 720; let use = a; if (!m[4] && m[7] && e < s) use = a === 'p' ? 'a' : 'p';
      return { h: +m[2], m: +(m[3] || 0), ap: use, dur };
    });
    cut(new RegExp(`(?:\\bat|@|\\bby)\\s*(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?(?![\\d:/])${no}`, 'i'), m => ({ h: +m[1], m: +(m[2] || 0), ap: ap(m[3]) }));
    cut(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm|a\.m\.|p\.m\.)(?!\w)/i, m => ({ h: +m[1], m: +(m[2] || 0), ap: ap(m[3]) }));
    cut(/\b(\d{1,2}):(\d\d)\b/, m => ({ h: +m[1], m: +m[2], ap: '' }));
    cut(/\b(?:at )?noon\b/i, () => ({ h: 12, m: 0, ap: 'p' }));
    cut(/\b(?:at )?midnight\b/i, () => ({ h: 11, m: 59, ap: 'p' }));
    const dm = text.match(/\bfor (\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/i);
    if (dm) { const d = Math.round(+dm[1] * (/^h/i.test(dm[2]) ? 60 : 1)); if (d > 0 && d < 1000) { text = text.replace(dm[0], ' '); r = r || {}; r.dur = d; } }
    return { text, ...(r || {}) };
  }

  const KIND = [['test', /\b(test|quiz|exam|midterm|final)\b/i], ['project', /\b(project|essay|presentation|paper)\b/i], ['hw', /\b(homework|hw|worksheet|assignment|lab|problem set|due)\b/i]];
  function findClass(text, classes) {
    const t = text.toLowerCase(); let best = null, len = 0;
    for (const c of classes) for (const a of [c.name, ...(c.alias || [])]) {
      const k = a.toLowerCase(); if (k.length > len && new RegExp(`(^|[^a-z])${k.replace(/[^a-z0-9 ]/g, '.')}($|[^a-z])`).test(t)) { best = c; len = k.length; }
    }
    return best;
  }

  // "gym at 8, chem test friday" -> list of drafts
  function parseDay(input, o) {
    const parts = [];
    const guarded = input.replace(/\b(every|each)\s+[^,;]*?(?:day|mon|tue|wed|thu|fri|sat|sun)[a-z]*(?:\s*,\s*(?:and\s+)?(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*)+/gi, m => m.replace(/,/g, '\u0001'));
    for (const c of guarded.split(/\s*(?:[,;\n]|\band then\b|\bthen\b)\s*/i)) {
      let rest = c.replace(/\u0001/g, ',').replace(/^and\s+/i, ''), m;
      const has = s => { const t = takeTime(s); return t.h !== undefined || !!takeDate(s, o.today).date; };
      while ((m = rest.match(/^(.*?)\s+and\s+(.*)$/i)) && has(m[1]) && !/\b(every|each)\b/i.test(m[1])) { parts.push(m[1]); rest = m[2]; }
      if (rest.trim()) parts.push(rest);
    }
    let carry = null; const out = [];
    parts.forEach((raw, i) => {
      const pm = /\b(tonight|this evening|in the evening|this afternoon|in the afternoon|at night|after (?:school|practice))\b/i.test(raw), am = /\b(this morning|in the morning|breakfast|wake up|before school)\b/i.test(raw);
      const d = takeDate(raw, o.today), t = takeTime(d.text);
      let title = t.text.replace(/\b(tonight|this evening|in the evening|this afternoon|in the afternoon|this morning|in the morning)\b/ig, ' ');
      const kind = (KIND.find(k => k[1].test(raw)) || [])[0], cls = findClass(raw, o.classes || []);
      const school = kind && (cls || /\bdue\b/i.test(raw) || kind === 'test' || kind === 'hw');
      title = title.replace(/\s+/g, ' ').replace(/\b(due|by|on|at)\s*$/i, '').replace(/\bdue\b/i, '').replace(/^\s*(i have|i've got|there'?s|i need to|need to|have to|go to)\s+(an?\s+)?/i, '').replace(/\s+/g, ' ').replace(/^[\s\-–.]+|[\s\-–.]+$/g, '');
      if (!title) return;
      if (d.date && !school) carry = d.date;
      const date = d.date || carry || (school ? addD(o.today, 1) : o.day || o.today);
      let time = null, amb = false;
      if (t.h !== undefined) {
        let h = t.h;
        if (t.ap) h = h % 12 + (t.ap === 'p' ? 12 : 0);
        else if (h <= 12 && h > 0) {
          amb = true; const as = h % 12, sch = o.schoolDay && o.schoolDay(date);
          if (pm) h = as + 12; else if (am) h = as; else if (h === 12) h = 12; else if (h < 7) h = as + 12;
          else if (date === o.today && as * 60 + t.m <= o.now) h = as + 12; else if (sch && h < 10) h = as + 12; else h = as;
          if (pm || am) amb = false;
        }
        time = `${pad(h)}:${pad(t.m)}`;
      }
      const key = out.length;
      const ov = o.over && o.over[key] || {};
      if (amb && ov.flip) time = hm((mins(time) + 720) % 1440);
      if (ov.time) { time = ov.time; amb = false; }
      out.push({ title: cap(title), date: ov.date || date, time, dur: t.dur || null, amb: amb && !ov.flip, flip: amb || !!ov.flip, repeat: d.repeat, school: school ? kind : null, cls: cls ? cls.id : null, dated: !!d.date });
    });
    return out;
  }

  // ---------- exercises
  const X = (m, u = 'lb', a = '', s = 0) => ({ m: m.split(' '), u, a: a ? a.split('|') : [], s });
  const LIB = {
    'Bench press': X('chest delts triceps', 'lb', 'bench', 45), 'Overhead press': X('delts triceps', 'lb', 'ohp|shoulder press|military press', 45),
    'Incline dumbbell press': X('chest delts', 'lb', 'incline', 15), 'Lateral raise': X('delts', 'lb', 'laterals|lat raise', 5),
    'Triceps pushdown': X('triceps', 'lb', 'pushdown|tricep pushdown|triceps', 20), 'Push-up': X('chest triceps delts', 'reps', 'pushups|pushup|push ups'), 'Dip': X('chest triceps', 'reps', 'dips'),
    'Squat': X('quads glutes', 'lb', 'squats|back squat', 45), 'Goblet squat': X('quads glutes', 'lb', 'goblet', 20), 'Front squat': X('quads abs', 'lb', '', 45),
    'Deadlift': X('hams glutes lowerback', 'lb', 'deads|dead', 95), 'Romanian deadlift': X('hams glutes', 'lb', 'rdl', 45), 'Leg press': X('quads glutes', 'lb', '', 90), 'Hip thrust': X('glutes hams', 'lb', '', 45),
    'Walking lunge': X('quads glutes', 'lb', 'lunge|lunges', 10), 'Leg curl': X('hams', 'lb', 'ham curl', 30), 'Leg extension': X('quads', 'lb', '', 30), 'Calf raise': X('calves', 'lb', 'calf|calves', 45), 'Box jump': X('quads calves glutes', 'reps', 'box jumps'),
    'Lat pulldown': X('lats biceps', 'lb', 'pulldown', 50), 'Pull-up': X('lats biceps', 'reps', 'pullups|pullup|pull ups|chin up|chinups'), 'Barbell row': X('lats traps biceps', 'lb', 'row|rows|bent over row', 45), 'Dumbbell row': X('lats biceps', 'lb', 'db row', 20),
    'Face pull': X('delts traps', 'lb', 'face pulls', 20), 'Biceps curl': X('biceps', 'lb', 'curl|curls|bicep curl', 15), 'Hammer curl': X('biceps forearms', 'lb', '', 15), 'Shrug': X('traps', 'lb', 'shrugs', 45), 'Farmer carry': X('forearms traps abs', 'sec', 'farmers carry|carry'),
    'Plank': X('abs', 'sec'), 'Side plank': X('obliques', 'sec'), 'Russian twist': X('obliques abs', 'reps', 'twists'), 'Hanging knee raise': X('abs', 'reps', 'knee raise|leg raise'), 'Back extension': X('lowerback glutes', 'reps'),
    'Jump rope': X('calves', 'sec', 'rope'), 'Lateral shuffle': X('quads glutes', 'sec', 'shuffle|slides'), 'Approach and break down': X('quads glutes calves', 'reps', 'approach|approaches'), 'Drop step and run': X('hams glutes quads', 'reps', 'drop step'), '40-yard sprint': X('hams quads calves', 'reps', 'sprint|sprints|40'), 'Wall ball': X('forearms delts', 'reps', 'wallball'),
    'Run': X('quads hams calves', 'run', 'jog|ran|mile run')
  };
  const lib = n => LIB[n] || { m: [], u: 'lb', a: [], s: 0 };
  const MN = { chest: 'chest', delts: 'shoulders', triceps: 'triceps', biceps: 'biceps', forearms: 'forearms', traps: 'traps', lats: 'back', abs: 'abs', obliques: 'obliques', lowerback: 'lower back', glutes: 'glutes', quads: 'quads', hams: 'hamstrings', calves: 'calves' };

  function findEx(t, extra = []) {
    t = t.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, ' ').trim(); if (!t) return null;
    const names = [...new Set([...extra, ...Object.keys(LIB)])];
    return names.find(n => n.toLowerCase() === t || lib(n).a.includes(t)) || names.find(n => n.toLowerCase().startsWith(t)) || (t.length > 3 && names.find(n => n.toLowerCase().includes(t))) || null;
  }
  const clock = s => { const m = String(s).trim().match(/^(?:(\d+):)?(\d+):(\d\d)$/); return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] : /^\d+(\.\d+)?$/.test(String(s).trim()) ? Math.round(+s * 60) : null; };
  const fmtS = s => { s = Math.round(s); const h = Math.floor(s / 3600); return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`; };

  // "bench 190 x 5", "run 2 mi 18:30", "plank 45 sec", "pull ups 8"
  function parseSet(text, extra) {
    const s = text.trim(); let m;
    if ((m = s.match(/^(?:run|ran|jog(?:ged)?)\s+(\d+(?:\.\d+)?)\s*(k|km|mi|miles?)?\s*(?:in\s+)?(\d+:\d\d(?::\d\d)?)?$/i))) {
      const km = /^k/i.test(m[2] || ''); const mi = Math.round((km ? +m[1] * .621371 : +m[1]) * 100) / 100;
      return { name: 'Run', mi, sec: m[3] ? clock(m[3]) : null, ok: !!m[3], hint: m[3] ? '' : 'Add the time, like run 2 mi 18:30' };
    }
    if ((m = s.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:lbs?|pounds)?\s*(?:x|×|\*|for)\s*(\d+)(?:\s*(?:x|×)\s*(\d+))?$/i))) {
      const n = findEx(m[1], extra); if (n) return { name: n, w: +m[2], r: +m[3], times: Math.min(+(m[4] || 1), 10), ok: true };
      return { ok: false, hint: `No exercise called “${m[1]}” yet. Add it with Add exercise.` };
    }
    if ((m = s.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(sec|seconds?|s|min|reps?)?$/i))) {
      const n = findEx(m[1], extra); if (n) { const u = lib(n).u; if (u === 'lb') return { name: n, ok: false, hint: `${n}. Add the reps, like ${m[1]} ${m[2]} x 5` }; return { name: n, r: /^min/i.test(m[3] || '') ? +m[2] * 60 : +m[2], ok: true, times: 1 }; }
    }
    const n = findEx(s.replace(/[\d.x×]+\s*$/i, ''), extra);
    if (n) return { name: n, ok: false, hint: lib(n).u === 'lb' ? `${n}. Add the weight, like ${s.replace(/\s*[\d.x×]+\s*$/i, '')} 95 x 8` : `${n}. Add the ${lib(n).u === 'sec' ? 'seconds' : 'reps'}` };
    return { ok: false, hint: 'Write it like bench 95 x 8, or run 2 mi 18:30' };
  }

  // Lines copied from Apple Health / a Shortcut
  function parseWatch(text) {
    const o = {}; const t = text.replace(/(\d),(\d{3})/g, '$1$2');
    const g = (re, k, f) => { const m = t.match(re); if (m) { const v = f ? f(m) : Math.round(+m[1]); if (v !== null && !isNaN(v)) o[k] = v; } };
    g(/sleep\D{0,12}(\d+(?:\.\d+)?)\s*(?:(h|:)[a-z]*\s*(\d{1,2})?)?/i, 'sleep', m => { let v = +m[1]; if (m[2] && m[3]) v += +m[3] / 60; else if (v > 1440) v /= 3600; else if (v > 24) v /= 60; return Math.round(v * 100) / 100; });
    g(/steps?\D{0,12}(\d+(?:\.\d+)?)/i, 'steps'); if (o.steps === undefined) g(/(\d+(?:\.\d+)?)\s*steps/i, 'steps');
    g(/exercise\D{0,20}(\d+(?:\.\d+)?)/i, 'ex'); g(/(?:resting|rhr)\D{0,20}(\d+(?:\.\d+)?)/i, 'rhr'); g(/(?:hrv|variability)\D{0,12}(\d+(?:\.\d+)?)/i, 'hrv');
    const r = t.match(/(?:run|running|distance)\D{0,12}(\d+(?:\.\d+)?)\s*(km|mi)?\D{0,12}(\d+:\d\d(?::\d\d)?)/i);
    if (r) o.run = { mi: Math.round((r[2] && /km/i.test(r[2]) ? +r[1] * .621371 : +r[1]) * 100) / 100, sec: clock(r[3]) };
    return o;
  }

  // ---------- grades
  const PM = [[93, 4, 'A'], [90, 3.7, 'A-'], [87, 3.3, 'B+'], [83, 3, 'B'], [80, 2.7, 'B-'], [77, 2.3, 'C+'], [73, 2, 'C'], [70, 1.7, 'C-'], [67, 1.3, 'D+'], [63, 1, 'D'], [60, .7, 'D-'], [-1, 0, 'F']];
  const FL = [[90, 4, 'A'], [80, 3, 'B'], [70, 2, 'C'], [60, 1, 'D'], [-1, 0, 'F']];
  const letter = (p, sc) => { const r = (sc === 'flat' ? FL : PM).find(x => p >= x[0]); return { l: r[2], g: r[1] }; };
  function grade(c) {
    if (c.scores && c.scores.length) { const a = c.scores.reduce((s, x) => s + x.s, 0), b = c.scores.reduce((s, x) => s + x.of, 0); return b ? Math.round(a / b * 1000) / 10 : null; }
    return typeof c.grade === 'number' ? c.grade : null;
  }
  function gpa(classes, sc) {
    const g = classes.filter(c => !c.nograde), w = g.map(c => [c, grade(c)]).filter(x => x[1] !== null); if (!w.length) return { n: 0, of: g.length };
    const u = w.map(([, p]) => letter(p, sc).g), b = w.map(([c, p]) => { const x = letter(p, sc).g; return x ? x + (c.level === 'ap' ? 1 : c.level === 'honors' ? .5 : 0) : 0; });
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length; return { n: w.length, of: g.length, u: avg(u), w: avg(b) };
  }

  return { pad, ds, pd, addD, diff, dow, monday, DAYS, MON, wd, md, mins, hm, t12, cap, rel, holiday, parseDay, LIB, lib, MN, findEx, parseSet, parseWatch, clock, fmtS, letter, grade, gpa };
})();
if (typeof module !== 'undefined') module.exports = P;
