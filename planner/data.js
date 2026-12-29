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
    cut(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/i, m => { const k = +m[1]; if (k < 1 || k > 31) return false; const t = pd(today); let y = t.getFullYear(), o = t.getMonth() + (k < t.getDate() ? 1 : 0); while (new Date(y, o, k, 12).getDate() !== k) o++; date = ds(new Date(y, o, k, 12)); });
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
      out.push({ raw, title: cap(title), date: ov.date || date, time, dur: t.dur || null, amb: amb && !ov.flip, flip: amb || !!ov.flip, repeat: d.repeat, school: school ? kind : null, cls: cls ? cls.id : null, dated: !!d.date });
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
    'Run': X('quads hams calves', 'run', 'jog|ran|mile run'),
    'Bulgarian split squat': X('quads glutes', 'lb', 'split squat|split squats', 10), 'Trap bar deadlift': X('quads hams glutes traps', 'lb', 'trap bar|hex bar', 95), 'Dumbbell bench press': X('chest triceps delts', 'lb', 'db bench', 20), 'Inverted row': X('lats biceps traps', 'reps', 'inverted rows'), 'Band pull-apart': X('delts traps', 'reps', 'pull aparts'),
    'Glute bridge': X('glutes hams', 'reps', 'glute bridges'), 'Dead bug': X('abs', 'reps', 'dead bugs'), 'Bird dog': X('lowerback abs glutes', 'reps', 'bird dogs'), 'Pallof press': X('obliques abs', 'lb', 'pallof', 10), 'Bicycle crunch': X('abs obliques', 'reps', 'bicycles|crunches'), 'Bodyweight squat': X('quads glutes', 'reps', 'air squat|air squats'), 'Mountain climber': X('abs quads', 'sec', 'mountain climbers'),
    'Broad jump': X('glutes quads calves', 'reps', 'broad jumps'), 'Skater jump': X('glutes quads', 'reps', 'skaters'), '10-yard burst': X('quads glutes calves', 'reps', 'bursts'), 'Pro agility 5-10-5': X('quads glutes calves', 'reps', '5-10-5|pro agility'), 'Zigzag drop steps': X('hams glutes quads', 'reps', 'zigzags|zigzag'), 'Backpedal, turn and run': X('hams quads calves', 'reps', 'backpedal|backpedals'), 'Mirror drill': X('quads glutes', 'sec', 'mirror'),
    'Hard run, easy walk': X('quads hams calves', 'reps', 'intervals|interval'), '100-yard stride': X('hams quads calves', 'reps', 'strides|stride'), 'Cradle and run': X('forearms calves', 'sec', 'cradling|cradle'),
    'Wall ball, strong hand': X('forearms delts', 'reps'), 'Wall ball, off hand': X('forearms delts', 'reps'), 'Wall ball, quick stick': X('forearms delts triceps', 'reps', 'quick stick|quick sticks'), 'Ground ball scoops': X('forearms hams glutes', 'reps', 'ground balls|gbs|scoops'), 'Long pass to a target': X('forearms delts obliques', 'reps', 'long passes'),
    'Warm-up jog': X('calves quads hams', 'sec', 'warmup|warm up'), 'Leg swings': X('hams glutes', 'reps'), 'Lunge and reach': X('glutes quads', 'reps'), 'High knees': X('quads calves', 'sec'), 'Hip flexor stretch': X('quads glutes', 'sec', 'hip flexor'), 'Hamstring stretch': X('hams', 'sec'), 'Calf stretch': X('calves', 'sec'), 'Pigeon stretch': X('glutes', 'sec', 'pigeon'), 'Open book': X('obliques lats', 'reps'), 'Child’s pose': X('lats lowerback', 'sec', 'childs pose'), 'Doorway chest stretch': X('chest delts', 'sec')
  };
  // How to do each one, in a sentence or two
  const HOW = {
    'Bench press': 'Feet flat, shoulder blades squeezed together. Lower to mid-chest, then press. Always use a spotter.', 'Overhead press': 'Squeeze your glutes and press straight up past your face. Don’t lean back.', 'Incline dumbbell press': 'Bench at about 30 degrees. Lower until your elbows are just below your shoulders.', 'Lateral raise': 'Lift to shoulder height with soft elbows. Go light and slow on the way down.', 'Triceps pushdown': 'Pin your elbows to your sides and only move your forearms.', 'Push-up': 'Body in one straight line. Chest almost touches the floor every rep.', 'Dip': 'Lower until your elbows hit 90 degrees. Stop there if your shoulders pinch.',
    'Squat': 'Brace, sit down between your hips, and keep your whole foot on the floor. Set the safety bars.', 'Goblet squat': 'Hold a dumbbell at your chest. Elbows go inside your knees at the bottom.', 'Front squat': 'Elbows high, chest tall. Lighter than your back squat.', 'Deadlift': 'Bar over mid-foot, back flat, push the floor away. End the set when your back rounds.', 'Romanian deadlift': 'Soft knees. Push your hips back until your hamstrings stretch, then stand tall.', 'Leg press': 'Lower until your knees are near 90 degrees. Don’t lock out hard.', 'Hip thrust': 'Shoulders on a bench. Drive through your heels and pause at the top.', 'Walking lunge': 'Long step, back knee just above the floor. Reps are per leg.', 'Leg curl': 'Curl fast, lower for three counts.', 'Leg extension': 'Pause at the top, then lower slowly.', 'Calf raise': 'Full stretch at the bottom, one-second pause at the top.', 'Box jump': 'Land soft and quiet with bent knees. Step down, never jump down.',
    'Lat pulldown': 'Pull your elbows to your back pockets. No swinging.', 'Pull-up': 'Start from a dead hang. Use a band if you can’t reach the reps yet.', 'Barbell row': 'Hinge over with a flat back and pull to your belly button.', 'Dumbbell row': 'One hand on the bench. Pull to your hip. Reps are per arm.', 'Face pull': 'Pull the rope to your eyebrows and finish with your thumbs pointing back.', 'Biceps curl': 'Elbows stay at your sides. Lower all the way.', 'Hammer curl': 'Palms face each other the whole time. Good for stick strength.', 'Shrug': 'Straight up, pause, straight down. No rolling.', 'Farmer carry': 'Heavy dumbbells, tall posture, quick small steps.',
    'Plank': 'Elbows under shoulders, glutes tight. Stop when your hips sag.', 'Side plank': 'Straight line from head to feet. Seconds are per side.', 'Russian twist': 'Lean back a little and turn your shoulders, not just your arms.', 'Hanging knee raise': 'Knees to your chest without swinging.', 'Back extension': 'Rise until your body is straight, no higher.', 'Jump rope': 'Small bounces on the balls of your feet. Turn it with your wrists.', 'Lateral shuffle': 'Hips low, feet never cross. Stick in your hands if you have it.', 'Approach and break down': 'Sprint 10 yards, then chop your feet and get low at stick length.', 'Drop step and run': 'Open your hips, push off the back foot, and sprint 10 yards.', '40-yard sprint': 'All out. Walk back and rest until your breathing is easy again.', 'Wall ball': 'Stand about 5 yards away and split the reps between hands.', 'Run': 'Go at a pace where you can still talk. Walk breaks count.',
    'Bulgarian split squat': 'Back foot on a bench. Drop straight down. Reps are per leg.', 'Trap bar deadlift': 'Stand inside the bar, chest up, and push the floor away.', 'Dumbbell bench press': 'Lower to chest level and press up and slightly in.', 'Inverted row': 'Bar at waist height, body straight, pull your chest to it.', 'Band pull-apart': 'Arms straight, pull the band to your chest, and squeeze your shoulder blades.', 'Glute bridge': 'Drive through your heels and hold the top for one second.', 'Dead bug': 'Lower back pressed to the floor. Reach the opposite arm and leg, slowly.', 'Bird dog': 'On hands and knees, reach the opposite arm and leg without tilting.', 'Pallof press': 'Stand sideways to the cable and press out. Don’t let it turn you.', 'Bicycle crunch': 'Slow. Shoulder toward the opposite knee.', 'Bodyweight squat': 'Thighs level with the floor, chest up.', 'Mountain climber': 'Hips level, quick knees.', 'Broad jump': 'Jump forward as far as you can and stick the landing for two seconds.', 'Skater jump': 'Jump side to side off one foot. Land with a bent knee. Reps are per side.', '10-yard burst': 'Explode from a defensive stance. Full rest between reps.', 'Pro agility 5-10-5': '5 yards one way, 10 back, 5 to finish. Stay low on the turns.', 'Zigzag drop steps': 'Shuffle 5 yards, drop step, shuffle the other way. Go 30 yards.', 'Backpedal, turn and run': 'Backpedal 5 yards, open your hips, and sprint 10. Switch sides each rep.', 'Mirror drill': 'Have a partner move and stay in front of them. Alone, change direction every few steps.', 'Hard run, easy walk': 'Run hard for 1 minute, then walk for 1 minute. That’s one rep.', '100-yard stride': 'About 75% speed, tall and relaxed. Walk back.', 'Cradle and run': 'Jog and cradle, switching hands every 10 yards. Use your long pole.', 'Wall ball, strong hand': 'Aim at one spot. Catch by your ear, throw overhand.', 'Wall ball, off hand': 'Same spot, weaker hand. Slow and clean beats fast.', 'Wall ball, quick stick': 'No cradle between the catch and the throw.', 'Ground ball scoops': 'Hips low, bottom hand low, run through the ball.', 'Long pass to a target': 'Pick a spot 25 yards away. Step and follow through.', 'Warm-up jog': 'Easy. Your breathing should barely change.', 'Leg swings': 'Hold a wall and swing forward and back. Reps are per leg.', 'Lunge and reach': 'Lunge, then reach both arms up and lean back a little.', 'High knees': 'Quick feet, knees to hip height.', 'Hip flexor stretch': 'One knee down, tuck your hips, lean forward. Seconds are per side.', 'Hamstring stretch': 'Straight leg, flat back, reach forward. Seconds are per side.', 'Calf stretch': 'Hands on a wall, back heel down. Seconds are per side.', 'Pigeon stretch': 'Front shin across, hips square. Ease off if your knee hurts.', 'Open book': 'Lie on your side with knees bent and open your top arm to the floor. Reps are per side.', 'Child’s pose': 'Hips to heels, arms long, slow breaths.', 'Doorway chest stretch': 'Forearms on the frame, step through until you feel it.'
  };
  // Whole workouts. re is how they're recognized when described in plain words.
  const w_ = (name, cat, min, why, re, ex, kind = 'lift') => ({ name, cat, min, why, re, kind: kind === 'lift' && cat !== 'str' ? 'field' : kind, ex: ex.map(([n, s, r]) => n === 'Run' ? { n, mi: s } : { n, s, r }) });
  const WK = {
    'l-lower': w_('Leg strength', 'str', 50, 'Stronger legs make you faster and harder to move on defense.', /\b(leg(s| day| workout| strength)?|lower( body)?|squats?)\b/i, [['Warm-up jog', 1, 180], ['Leg swings', 1, 10], ['Squat', 4, 6], ['Romanian deadlift', 3, 8], ['Bulgarian split squat', 3, 8], ['Calf raise', 3, 12], ['Plank', 3, 40]]),
    'l-push': w_('Push: chest and shoulders', 'str', 45, 'Pressing strength for body checks and holding your ground.', /\b(push( day| workout)?|chest( day)?|bench( day)?|shoulders?( day)?)\b(?!-?\s?ups?)/i, [['Band pull-apart', 2, 15], ['Bench press', 4, 6], ['Overhead press', 3, 8], ['Incline dumbbell press', 3, 10], ['Lateral raise', 3, 12], ['Triceps pushdown', 3, 12]]),
    'l-pull': w_('Pull: back and arms', 'str', 45, 'Grip and pulling power for a long pole.', /\b(pull( day| workout)|back (day|workout|and)|arms?( day| workout)|biceps)\b/i, [['Dead bug', 2, 8], ['Pull-up', 4, 6], ['Barbell row', 3, 8], ['Face pull', 3, 15], ['Hammer curl', 3, 10], ['Farmer carry', 3, 40]]),
    'l-upper': w_('Upper body', 'str', 45, 'Push and pull in one session.', /\bupper( body)?\b/i, [['Band pull-apart', 2, 15], ['Dumbbell bench press', 4, 8], ['Dumbbell row', 4, 8], ['Overhead press', 3, 8], ['Lat pulldown', 3, 10], ['Farmer carry', 3, 40]]),
    'l-full': w_('Full-body strength', 'str', 50, 'The best choice when you can only lift once or twice this week.', /\b(full[- ]?body|total body|lift(ing)?|weights?|weight ?room|strength)\b/i, [['Warm-up jog', 1, 180], ['Trap bar deadlift', 4, 5], ['Dumbbell bench press', 3, 8], ['Goblet squat', 3, 10], ['Pull-up', 3, 6], ['Pallof press', 3, 10]]),
    'l-home': w_('No-gym workout', 'str', 25, 'Works in your room. No equipment.', /\b(home workout|no[- ]gym|body ?weight|push-?ups)\b/i, [['High knees', 2, 30], ['Push-up', 4, 12], ['Bodyweight squat', 4, 20], ['Glute bridge', 3, 15], ['Mountain climber', 3, 30], ['Side plank', 2, 30]]),
    'l-speed': w_('Speed and power', 'spd', 40, 'Short, fast and fully rested. That’s what builds speed.', /\b(speed|sprints?|sprinting|power|plyos?|plyometrics|explosive)\b/i, [['Warm-up jog', 1, 240], ['Leg swings', 1, 10], ['Broad jump', 3, 5], ['10-yard burst', 6, 1], ['40-yard sprint', 5, 1], ['Skater jump', 3, 6]]),
    'l-foot': w_('Defensive footwork', 'lax', 35, 'The footwork you use on every dodge.', /\b(footwork|agility|foot ?work|defen[sc]e (drills?|work)|d-?pole drills?)\b/i, [['Warm-up jog', 1, 180], ['Lateral shuffle', 4, 20], ['Approach and break down', 6, 1], ['Zigzag drop steps', 4, 1], ['Backpedal, turn and run', 6, 1], ['Mirror drill', 4, 20]]),
    'l-wall': w_('Wall ball', 'lax', 25, 'Off-hand reps are what coaches notice at tryouts.', /\b(wall ?ball|stick ?(work|skills)|passing)\b/i, [['Wall ball, strong hand', 2, 50], ['Wall ball, off hand', 3, 50], ['Wall ball, quick stick', 3, 25], ['Ground ball scoops', 3, 10]]),
    'l-try': w_('Tryout tune-up', 'lax', 50, 'A bit of everything a tryout asks for.', /\b(try-?out( prep| practice| workout)?s?)\b/i, [['Warm-up jog', 1, 240], ['Pro agility 5-10-5', 4, 1], ['Approach and break down', 6, 1], ['Ground ball scoops', 3, 10], ['Long pass to a target', 3, 10], ['Cradle and run', 3, 60], ['100-yard stride', 4, 1]]),
    'l-int': w_('Intervals', 'run', 25, 'The quickest way to last a whole practice.', /\b(intervals?|conditioning|cardio|hiit)\b/i, [['Warm-up jog', 1, 300], ['Hard run, easy walk', 8, 1], ['100-yard stride', 3, 1]]),
    'l-easy': w_('Easy run', 'run', 20, 'Slow on purpose. It builds the base for everything else.', /\b(run(ning)?|jog(ging)?)\b/i, [['Run', 1.5]], 'run'),
    'l-long': w_('Long run', 'run', 35, 'Once a week. Add a quarter mile when it feels easy.', /\blong run\b/i, [['Run', 3]], 'run'),
    'l-core': w_('Core', 'rec', 15, 'A tight middle keeps you balanced through contact.', /\b(core|abs|ab workout)\b/i, [['Dead bug', 3, 8], ['Plank', 3, 45], ['Side plank', 2, 30], ['Bicycle crunch', 3, 16], ['Bird dog', 2, 8]]),
    'l-mob': w_('Stretch and recover', 'rec', 15, 'Good after practice or on a rest day.', /\b(mobility|yoga|recovery (day|workout)|stretching)\b/i, [['Hip flexor stretch', 2, 40], ['Hamstring stretch', 2, 40], ['Pigeon stretch', 2, 40], ['Calf stretch', 2, 30], ['Open book', 1, 8], ['Child’s pose', 1, 60]])
  };
  const CATS = [['str', 'Strength'], ['lax', 'Lacrosse'], ['spd', 'Speed'], ['run', 'Running'], ['rec', 'Core and stretch']];
  // More specific names first, so "long run" beats "run" and "speed work" beats "lifting"
  const ORDER = ['l-long', 'l-home', 'l-try', 'l-foot', 'l-wall', 'l-speed', 'l-int', 'l-full', 'l-upper', 'l-pull', 'l-push', 'l-lower', 'l-core', 'l-mob', 'l-easy'];
  function findWk(t) {
    if (/\b(study|homework|hw|test|quiz|essay|class|errands?|to the store|chest cold|run to|run by|run for|lift home|a lift|watch|buy|pick up|coach|dentist|doctor|meeting|legs hurt|pass(ing)? out|running late)\b/i.test(t)) return null;
    const mi = t.match(/(\d+(?:\.\d+)?)\s*(k|km|mi|miles?)\b/i), id = ORDER.find(i => WK[i].re.test(t)) || (mi && /\b(run|jog)/i.test(t) ? 'l-easy' : null) || (/^(work(ing)? ?out|gym|the gym|exercise|train(ing)?|gym (session|time|workout))\b/i.test(t) ? 'day' : null); if (!id) return null;
    return { id, mi: mi && ['l-easy', 'l-long'].includes(id) ? Math.round((/^k/i.test(mi[2]) ? +mi[1] * .621371 : +mi[1]) * 100) / 100 : null };
  }

  // A few sentences about what's coming up -> sorted items with days, times and open spots.
  // o.busy(date) lists [start, end, name] in minutes; o.bell(date) is the school day or null; o.practice(date) is when practice ends.
  const FILL = /^(?:(?:and|also|then|so|oh|ok(?:ay)?|um+|uh+|like|well|plus|please|but|maybe|after that|later|can you|could you|i|i'?m|i’m|we|we'?re|there'?s|there is|it'?s)\s+)*(?:(?:add|put|schedule|remind me|remember|have got|'?ve got|i'?ve got|i’ve got|got|have|has|going|gonna|gotta|need|want|wanna|would like|plan|should|must|supposed)\s+)*(?:(?:to|in|for me|do|go|also)\s+)*(?:(?:go|do)\s+(?:to\s+|some\s+|a\s+|an\s+|my\s+)?)?(?:(?:an?|my|the|some)\s+)?/i;
  const TPM = /\b(dinner|movies?|party|concert|game|homework|date|hang ?out|study|sleepover|supper|show)\b/i;
  function parsePlan(text, o) {
    let t = text.replace(/[’‘]/g, "'").replace(/\b([ap])\.\s?m\.?/gi, '$1m').replace(/\bhalf past (\d{1,2})\b/gi, '$1:30').replace(/\bquarter past (\d{1,2})\b/gi, '$1:15')
      .replace(/([.!?])(?=\s|$)/g, ';').replace(/\b(before|after) (school|practice) on\b/gi, '$1 $2')
      .replace(/\s+(?:and|but|then|so)\s+(?=(?:i|i'm|i've|we|then|also|there's|study|finish|call|text|clean|do|go|work|lift|meet|pick|get|help|start|stretch|pack|email|buy|watch|read|write|practice|wash|walk|have|need|leg|wall|chest|run)\b)/gi, '; ')
      .replace(new RegExp(`\\b(${WDR}|sun|mon|wed|sat|tomorrow|tmrw|\\d(?:st|nd|rd|th))\\s+(morning|afternoon|evening|night)\\b`, 'gi'), (m, d, p) => `${d} ${/night|evening/i.test(p) ? 'in the evening' : 'in the ' + p.toLowerCase()}`);
    const out = [], held = {}; let carry = null;
    for (const seg of t.split(/[;\n]+/)) {
      if (!seg.trim()) continue; const l = parseDay(seg, { ...o, over: {}, day: carry || o.day });
      const whole = takeDate(seg, o.today).date;
      l.forEach(x => {
        const src = x.raw; let title = x.title, part = /\b(before school|this morning|in the morning)\b/i.test(src) ? 'am' : /\bafter school\b/i.test(src) ? 'school' : /\bafter practice\b/i.test(src) ? 'practice' : /\b(afternoon)\b/i.test(src) ? 'pm' : /\b(tonight|evening|at night)\b/i.test(src) ? 'eve' : null;
        title = title.replace(/\b(before school|after school|after practice|at night|in the (?:morning|afternoon|evening))\b/gi, ' ').replace(/\s+/g, ' ').trim();
        const full = title; title = title.replace(FILL, '').replace(/^(?:for it|it)$/i, '').replace(/\s+(?:and|for|on|at|to|with|then|so|is|was|are)$/i, '').replace(/^[\s,.\-]+|[\s,.\-]+$/g, '').trim() || (full.length > 3 && !/^(i|and|also|have|need to|go to)\b/i.test(full) ? full : ''); if (!title || /^(and|also|the|that'?s it|that'?s all|thanks?|thank you)$/i.test(title)) return;
        if (x.dated && !x.school) carry = x.date; else if (!x.dated && whole && !x.school) x.date = whole;
        const stud = /^(study|studying|review|prep|prepare|go over|practice for|work on)\b/i.test(title);
        if (stud) { x.school = null; if (/\b(for )?it$/i.test(title)) { const p = [...out].reverse().find(z => z.school); if (p) { title = title.replace(/\b(?:for )?it$/i, 'for ' + p.title); if (x.dated) while (addD(x.date, 7) < p.date) x.date = addD(x.date, 7); } } }
        if (x.school === 'hw' && x.time && !/\bdue\b/i.test(src)) x.school = null;
        const wk = x.school || stud || x.repeat ? null : findWk(title), kind = x.school || (wk ? 'workout' : 'task');
        let time = x.time, amb = x.amb, found = false; if (time && amb && mins(time) < 720 && TPM.test(title)) { time = hm(mins(time) + 720); amb = false; }
        const n = held[src] = (held[src] || 0) + 1, key = src.trim().toLowerCase() + n, ov = (o.over || {})[key] || {}; if (ov.off) return; const date = ov.date || x.date;
        const dur = x.dur || (wk ? (WK[wk.id] || { min: 50 }).min : stud ? 40 : null);
        if (ov.time !== undefined) { time = ov.time; amb = false; }
        out.push({ key, title: cap(title), date, time, dur, amb, part, repeat: x.repeat, school: x.school, cls: x.cls, wk, kind, seek: ov.time === undefined && !time && !x.school && (wk || stud || part) });
      });
    }
    // Things with a set time go down first, then the rest fill open spots
    const mine = d => out.filter(x => x.date === d && x.time).map(x => [mins(x.time), mins(x.time) + (x.dur || 60), x.title]);
    for (const x of out.filter(x => x.seek)) {
      const d = x.date, b = o.bell && o.bell(d), pr = o.practice && o.practice(d), taken = [...(o.busy ? o.busy(d) : []), ...mine(d)], len = x.dur || 60, min = d === o.today ? o.now + 10 : 0;
      const eve = Math.max(18 * 60 + 30, pr || 0), W_ = { am: b ? [[375, b[0] - 15]] : [[540, 720]], pm: [[b ? b[1] + 20 : 780, 1080]], school: [[b ? b[1] + 20 : 900, 1140]], practice: [[(pr || 1080) + 30, 1320]], eve: [[eve, 1320]] }[x.part] || (b ? [[b[1] + 20, 1320]] : [[600, 1260]]);
      let hit = null; for (const [a, z] of [...W_, [b ? b[1] + 20 : 540, 1335]]) { for (let s = Math.ceil(Math.max(a, min) / 15) * 15; s + len <= z; s += 15) if (!taken.some(([p, q]) => s < q && s + len > p)) { hit = s; break; } if (hit !== null) break; }
      if (hit !== null) { x.time = hm(hit); x.found = true; }
    }
    for (const x of out) if (x.time && !x.repeat) { const a = mins(x.time), z = a + (x.dur || 60), b = o.bell && o.bell(x.date), c = [...(o.busy ? o.busy(x.date) : []), ...out.filter(y => y !== x && y.date === x.date && y.time).map(y => [mins(y.time), mins(y.time) + (y.dur || 60), y.title])].find(([p, q]) => a < q && z > p); x.clash = c ? c[2] : b && a < b[1] && z > b[0] ? 'school' : ''; }
    return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '99').localeCompare(b.time || '99'));
  }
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

  return { pad, ds, pd, addD, diff, dow, monday, DAYS, MON, wd, md, mins, hm, t12, cap, rel, holiday, parseDay, LIB, lib, HOW, WK, CATS, findWk, parsePlan, MN, findEx, parseSet, parseWatch, clock, fmtS, letter, grade, gpa };
})();
if (typeof module !== 'undefined') module.exports = P;
