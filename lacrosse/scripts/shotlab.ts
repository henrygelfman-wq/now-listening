// Isolated shots against a set goalie, no defenders: conversion by distance, angle and aim.
import { SKILL } from '../src/config'; import { TEAMS } from '../src/data/teams'; import { Match } from '../src/sim/match';
const N = +(process.argv[2] ?? 200);
export function lab(d: number, ang: number, aimZ: number, aimY: number, opts: { charge?: number; run?: number; feed?: boolean; style?: 0 | 1 | 2; skill?: number } = {}) {
  let g = 0, s = 0, miss = 0, pipe = 0; for (let i = 0; i < N; i++) {
    const m = new Match({ home: TEAMS[9], away: TEAMS[3], seed: 77 + i, quarterLen: 180, weather: 'clear', skill: [SKILL[2], SKILL[opts.skill ?? 2]], kind: 'practice', active: [[0, 1], [9]] });
    const p = m.players[0], q = m.players[1], G = m.players[19]; m.place(p, 40 - Math.cos(ang) * d, Math.sin(ang) * d, 0); m.place(q, 44, -5, Math.PI); m.place(G, 38.75, 0, Math.PI); const c = m.addCtrl(0, { pid: 0, lockPid: 0 } as any); c.lockPid = 0; const I = c.input;
    if (opts.feed) { m.gain(q, 'set'); for (let k = 0; k < 50; k++) m.step(); (m as any).setState(q, 'pass', 0.3); q.passTo = 0; I.aimZ = aimZ; I.aimY = aimY; I.shoot = false; } else { m.gain(p, 'set'); for (let k = 0; k < 30; k++) m.step(); }
    if (opts.run) { I.mx = 0; I.mz = opts.run; I.sprint = true; for (let k = 0; k < 25; k++) m.step(); }
    I.aimZ = aimZ; I.aimY = aimY; I.style = opts.style ?? 0; I.shoot = true; const T = opts.feed ? 120 : Math.round((opts.charge ?? 1) * 0.6 * 60); let res = ''; for (let k = 0; k < 260 && !res; k++) { if (k === T) I.shoot = false; if (opts.feed && m.ball.shot) I.shoot = false; m.step(); for (const e of m.events) { if (e.k === 'goal') res = 'g'; else if (e.k === 'save') res = 's'; else if (e.k === 'pipe') pipe++; } if (m.wantReset) res = res || 'm'; }
    if (res === 'g') g++; else if (res === 's') s++; else miss++;
  } return `goal ${(g / N * 100).toFixed(0)}% save ${(s / N * 100).toFixed(0)}% miss ${(miss / N * 100).toFixed(0)}% pipe ${pipe}`;
}
if (process.argv[1].includes('shotlab')) { for (const d of [4, 6, 8, 10, 12, 15, 18]) console.log(d + 'y corner lo', lab(d, 0, 0.74, 0.15), '| corner hi', lab(d, 0, 0.74, 0.84), '| centre', lab(d, 0, 0, 0.5), '| bounce', lab(d, 0, 0.7, -0.4)); for (const a of [0.4, 0.8, 1.2]) console.log('8y ang' + a, lab(8, a, -0.74, 0.15), '| near', lab(8, a, 0.74, 0.8)); console.log('tap 8y', lab(8, 0, .74, .15, { charge: 0.1 }), '| run 8y', lab(8, 0, .74, .15, { run: 1 }), '| feed 5y', lab(5, 0.2, .74, .2, { feed: true }), '| feed 5y centre', lab(5, 0.2, 0, .4, { feed: true })); }
