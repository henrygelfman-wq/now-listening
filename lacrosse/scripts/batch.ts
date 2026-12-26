// Headless AI vs AI games: npm run sim -- [games] [quarterLen] [skill]
import { SKILL } from '../src/config';
import { TEAMS, teamOvr } from '../src/data/teams';
import { Match } from '../src/sim/match';

const N = +(process.argv[2] ?? 112), Q = +(process.argv[3] ?? 180), SK = +(process.argv[4] ?? 2), SEED = +(process.argv[5] ?? 1);
const tot: Record<string, number> = {}; const add = (k: string, v = 1) => (tot[k] = (tot[k] ?? 0) + v);
let better = 0, decided = 0, ties = 0; const t0 = performance.now(); let ticks = 0, maxTick = 0; const xgB: number[][] = Array.from({ length: 10 }, () => [0, 0]), dB: number[][] = Array.from({ length: 10 }, () => [0, 0, 0]);
const pB: number[][] = Array.from({ length: 22 }, () => [0, 0]); let pk = -1;
const quartersOT: number[] = []; const problems: string[] = []; const margins: number[] = [];
for (let g = 0; g < N; g++) {
  const i = g % 12; let j = (g * 5 + 1 + Math.floor(g / 12)) % 12; if (j === i) j = (j + 5) % 12; const a = TEAMS[i], b = TEAMS[j]; // never a team against itself
  const m = new Match({ home: a, away: b, seed: SEED * 1000 + g, quarterLen: Q, weather: (['clear', 'overcast', 'rain', 'snow'] as const)[g % 4], skill: [SKILL[SK], SKILL[SK]] });
  let still = 0, lx = 0, lz = 0, n = 0; let lastShot: any = null;
  while (m.flow !== 'final' && n < 60 * 60 * 40) {
    const s = performance.now(); m.step(); const e = performance.now() - s; if (e > maxTick) maxTick = e; n++; ticks++;
    for (const ev of m.events) { add('ev.' + ev.k + (['violation', 'call', 'dodge', 'flag', 'check', 'shot'].includes(ev.k) ? ':' + ev.s : '')); if (ev.k === 'pass') { const a = m.players[ev.p!], q = m.players[ev.q!]; pk = Math.min(10, Math.floor(m.ai[a.team].passSafety(a, q, ev.s === 'lob') * 10)) + (ev.s === 'lob' ? 11 : 0); pB[pk][0]++; } if (ev.k === 'catch' && pk >= 0) { pB[pk][1]++; pk = -1; } if (ev.k === 'shot') { const S = m.lastShot!; lastShot = S; add('mph', ev.v!); add('shotdist', S.dist); } if (ev.k === 'goal' && lastShot) { xgB[Math.min(9, Math.floor(lastShot.xg * 10))][1]++; dB[Math.min(9, Math.floor(lastShot.dist / 2.5))][1]++; } if (ev.k === 'shot') { xgB[Math.min(9, Math.floor(lastShot.xg * 10))][0]++; dB[Math.min(9, Math.floor(lastShot.dist / 2.5))][0]++; } if (ev.k === 'save') dB[Math.min(9, Math.floor((lastShot?.dist ?? 0) / 2.5))][2]++; }
    if (n % 30 === 0) {
      for (const p of m.players) if (!Number.isFinite(p.x + p.z + p.vx + p.vz + p.face + p.stamina)) problems.push(`NaN g${g} t${n} p${p.id}`);
      if (!Number.isFinite(m.ball.x + m.ball.y + m.ball.z)) problems.push(`NaN ball g${g}`);
      const moved = Math.hypot(m.ball.x - lx, m.ball.z - lz) > 0.4; still = moved || m.flow !== 'play' ? 0 : still + 0.5; lx = m.ball.x; lz = m.ball.z;
      if (still > 12) { problems.push(`stuck g${g} t${n} mode ${m.ball.mode} holder ${m.ball.holder} phase ${m.ai[0].phase}/${m.ai[1].phase} intent ${m.ball.holder >= 0 ? m.ai[m.ball.holder < 10 ? 0 : 1].it[m.ball.holder % 10].mode : ''}`); still = 0; }
      if (problems.length > 12) break;
    }
  }
  if (m.flow !== 'final') problems.push(`unfinished g${g} q${m.quarter} flow ${m.flow}`);
  add('games'); add('min', m.playT / 60); quartersOT.push(m.quarter);
  for (const t of [0, 1]) for (const [k, v] of Object.entries(m.tstats[t])) add('t.' + k, v);
  for (const t of [0, 1]) { add('clear', m.clears[t][0]); add('clearN', m.clears[t][1]); add('mu', m.manup[t][0]); add('muN', m.manup[t][1]); }
  if (m.score[0] === m.score[1]) ties++; const d = teamOvr(a) - teamOvr(b); if (Math.abs(d) >= 2 && m.score[0] !== m.score[1]) { decided++; if (d > 0 === m.score[0] > m.score[1]) better++; } margins.push(Math.abs(m.score[0] - m.score[1]));
}
const G = tot.games * 2, per60 = (k: string) => ((tot[k] ?? 0) / G / (tot.min / tot.games) * 60).toFixed(1);
console.log(`games ${tot.games}  ms/tick ${((performance.now() - t0) / ticks).toFixed(4)} max ${maxTick.toFixed(1)}  live min/game ${(tot.min / tot.games).toFixed(1)}  OT ${quartersOT.filter(q => q > 4).length} ties ${ties}`);
console.log(`per team per 60: goals ${per60('t.g')} shots ${per60('t.sh')} SOG ${per60('t.sog')} saves ${per60('t.sv')} TO ${per60('t.to')} CT ${per60('t.ct')} GB ${per60('t.gb')} pen ${per60('t.pen')} passes ${per60('t.ps')} assists ${per60('t.a')}`);
console.log(`shooting ${(100 * tot['t.g'] / tot['t.sh']).toFixed(1)}%  save ${(100 * tot['t.sv'] / (tot['t.sv'] + tot['t.g'])).toFixed(1)}%  pass ${(100 * tot['t.pa'] / tot['t.ps']).toFixed(1)}%  clear ${(100 * tot.clear / tot.clearN).toFixed(1)}%  man-up ${(100 * tot.mu / Math.max(1, tot.muN)).toFixed(1)}% of ${tot.muN}  mph ${(tot.mph / tot['t.sh']).toFixed(0)} dist ${(tot.shotdist / tot['t.sh']).toFixed(1)}`);
console.log(`better team (2+ ovr) wins ${(100 * better / decided).toFixed(0)}% of ${decided}; avg margin ${(margins.reduce((a, b) => a + b, 0) / margins.length).toFixed(1)}`);
console.log('xG bins', xgB.map((b, i) => `${i / 10}:${b[0] ? (b[1] / b[0]).toFixed(2) : '-'}(${b[0]})`).join(' ')); console.log('dist bins g/sh/sv', dB.map((b, i) => `${i * 2.5}y:${b[0] ? (b[1] / b[0]).toFixed(2) : '-'}(${b[0]},${b[2]})`).join(' '));
console.log('pass safety', pB.map((b, i) => `${i > 10 ? 'L' : ''}${(i % 11) / 10}:${b[0] ? (b[1] / b[0]).toFixed(2) : '-'}(${b[0]})`).join(' '));
console.log(Object.entries(tot).filter(([k]) => k.startsWith('ev.')).sort().map(([k, v]) => `${k.slice(3)} ${(v / tot.games).toFixed(1)}`).join(' | '));
console.log('problems', problems.length, problems.slice(0, 12));
if (problems.length) process.exitCode = 1;
