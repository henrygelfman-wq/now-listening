import type { Person, TeamDef } from '../data/teams';
import type { Skill, WeatherId } from '../config';

export type TeamIdx = 0 | 1;
export type St = 'free' | 'dodge' | 'charge' | 'shoot' | 'pass' | 'fake' | 'check' | 'scoop' | 'stumble' | 'down' | 'dive'
  | 'save' | 'faceoff' | 'celebrate' | 'sulk' | 'box';
export type Act = '' | 'pass' | 'dodge' | 'fake' | 'hands' | 'poke' | 'slap' | 'body' | 'lift' | 'scoop' | 'intercept';
export type ShotStyle = 0 | 1 | 2;
export type FoMove = 'clamp' | 'rake' | 'jump';

/** The one interface through which both people and AI drive a player. */
export interface Cmd {
  mx: number; mz: number; sprint: boolean; guard: boolean; face: number | null;
  shoot: boolean; aimZ: number; aimY: number; style: ShotStyle;
  act: Act; target: number; lob: boolean;
}
export const newCmd = (): Cmd => ({ mx: 0, mz: 0, sprint: false, guard: false, face: null, shoot: false, aimZ: 0, aimY: 1, style: 0, act: '', target: -1, lob: false });

/** What a person at a keyboard, pad or touch screen asks for, before it becomes a Cmd. */
export interface HumanInput {
  mx: number; mz: number; sprint: boolean; guard: boolean; aim: number | null;
  shoot: boolean; aimZ: number; aimY: number; style: ShotStyle;
  act: Act; lob: boolean; slot: number; switchP: boolean; pick: boolean; slide: boolean; fo: FoMove | null;
}
export const newHuman = (): HumanInput => ({ mx: 0, mz: 0, sprint: false, guard: false, aim: null, shoot: false, aimZ: 0, aimY: 1, style: 0, act: '', lob: false, slot: -1, switchP: false, pick: false, slide: false, fo: null });

export interface Stat {
  g: number; a: number; sh: number; sog: number; gb: number; to: number; ct: number; sv: number; ga: number; fow: number; fol: number; pen: number; pim: number; ps: number; pa: number;
}
export const newStat = (): Stat => ({ g: 0, a: 0, sh: 0, sog: 0, gb: 0, to: 0, ct: 0, sv: 0, ga: 0, fow: 0, fol: 0, pen: 0, pim: 0, ps: 0, pa: 0 });

export interface Player {
  id: number; team: TeamIdx; slot: number; person: Person;
  x: number; z: number; vx: number; vz: number; px: number; pz: number; pface: number;
  face: number; hand: 1 | -1; stamina: number;
  st: St; t: number; dur: number;
  sub: string;                    // which dodge, check, style is running
  charge: number; aimZ: number; aimY: number; style: ShotStyle;
  passTo: number; lob: boolean; released: boolean;
  dirX: number; dirZ: number;     // direction of a dodge, check, dive or fall
  buf: Act; bufT: number; bufCmd: Cmd;
  quickShot: boolean; quickPass: number;
  cool: number; checkCool: number; dodgeN: number; dodgeT: number; lastDodge: string;
  guard: boolean; sprinting: boolean;
  checkHit: boolean; hitT: number; catchT: number; scoopT: number;
  off: boolean;                   // not taking part (drills)
  penalty: number;                // seconds left to serve, 0 when free
  want: Person | null;            // pending substitution
  creaseT: number; carryT: number; hold: number;
  /** Goalie stick, in the plane facing the shooter. */
  gk: { l: number; y: number; vl: number; vy: number; tl: number; ty: number; react: number; f: number; bite: number };
}

export interface ShotInfo {
  by: number; team: TeamIdx; x: number; z: number; speed: number; style: ShotStyle; bounce: boolean; quick: boolean; dive: boolean;
  t: number; onGoal: boolean; touched: boolean; pipe: boolean; saved: boolean; xg: number; dist: number; counted: boolean; assist: number;
}
export type BallMode = 'held' | 'pass' | 'shot' | 'loose' | 'net' | 'dead';
export interface Ball {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; px: number; py: number; pz: number;
  mode: BallMode; holder: number; lastTeam: TeamIdx; lastP: number; t: number;
  from: number; to: number; cx: number; cz: number; cT: number;   // pass: where and when it should be caught
  shot: ShotInfo | null; rolled: number;                          // bitmask of players who already had a try at it
}

export interface Ev { k: string; p?: number; q?: number; team?: TeamIdx; x?: number; y?: number; z?: number; v?: number; s?: string }

export type Flow = 'faceoff' | 'play' | 'dead' | 'goal' | 'break' | 'final';
export interface FaceoffState {
  phase: 'set' | 'live' | 'clamp'; t: number; whistle: number; men: [number, number];
  move: [FoMove | null, FoMove | null]; at: [number, number]; tell: [FoMove, FoMove]; plan: [FoMove, number][]; winner: TeamIdx | -1; clean: boolean; x: number;
}
export interface PenaltyRec { team: TeamIdx; pid: number; person: Person; kind: string; left: number; total: number; tech: boolean }
export interface Flag { team: TeamIdx; pid: number; kind: string; t: number; tech: boolean }

export interface MatchOpts {
  home: TeamDef; away: TeamDef; seed: number; quarterLen: number; weather: WeatherId;
  skill: [Skill, Skill]; kind?: 'match' | 'practice'; active?: [number[], number[]];
  offsideAssist?: boolean; penalties?: boolean;
}
