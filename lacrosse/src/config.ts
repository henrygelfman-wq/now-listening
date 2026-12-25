// Every tuning value in the game lives here. Units: yards, seconds, radians.
export const DT = 1 / 60;

export const FIELD = {
  halfL: 55, halfW: 30,
  goalX: 40,            // goal lines are 80 yards apart, 15 yards of space behind
  goalHalf: 1, goalH: 2, goalDepth: 2.33, pipeR: 0.045,
  crease: 3,            // 9 ft radius
  restrain: 20,         // restraining lines, 20 yards from midfield
  wingZ: 20, wingHalf: 10,
  subX: 5,              // the substitution box spans +-5 yards of midfield
  benchZ: 33,
};

export const RULES = {
  shotClock: 80, shotReset: 60, clearClock: 20,
  technical: 30, personal: 60,
  maxAttackHalf: 6, maxDefenseHalf: 7,
  restartGap: 5,        // defenders must give 5 yards on a restart
  flagMaxPlayOn: 9,     // longest a delayed flag lets play run
  deadBallMin: 1.1, deadBallMax: 4.5,
  goalPause: 3.4, quarterPause: 2.6,
  offsideGrace: 0.35, creaseGrace: 0.16,
  scorelessGrace: 0,
};

export const PHYS = {
  g: 10.73,
  ballR: 0.035,
  drag: 0.0042,         // quadratic drag, 1/yd
  bounce: 0.62, bounceFriction: 0.78,
  rollFriction: 3.4,
  pipeRestitution: 0.7,
  bodyRestitution: 0.28,
};

export const MOVE = {
  jog: 5.4,
  sprintMin: 7.1, sprintMax: 8.9,
  accelMin: 17, accelMax: 25,
  brake: 30,
  turn: 13,
  carrier: 0.955, longPole: 0.985, goalie: 0.86,
  back: 0.7, strafe: 0.86,
  guard: 0.66,
  chargeMul: 0.8,
  drain: 1 / 9.5, recover: 1 / 11, recoverIdle: 1 / 7,
  tiredAt: 0.3, tiredSlow: 0.17,
  radius: 0.48,
};

export const DODGE = {
  // duration, lateral burst, forward burst, stamina cost
  split: { dur: 0.36, lat: 7.6, fwd: 4.6, cost: 0.09, power: 0.5 },
  roll:  { dur: 0.52, lat: 6.2, fwd: 3.6, cost: 0.10, power: 0.56 },
  face:  { dur: 0.30, lat: 4.6, fwd: 6.4, cost: 0.07, power: 0.42 },
  bull:  { dur: 0.60, lat: 0.0, fwd: 7.4, cost: 0.13, power: 0.45 },
  range: 2.7,           // how close a defender must be to get beaten
  cooldown: 0.34,
  stale: 0.13,          // each repeat of the same move inside staleTime is worth less
  staleTime: 7,
  beatMin: 0.32, beatMax: 0.85,
};

export const SHOT = {
  chargeTime: 0.6, minWindup: 0.12, overHold: 1.25, release: 0.075, follow: 0.36,
  vMin: 25, vMax: 38, vPow: 10,
  sigma: 0.034,         // base angular error at full charge with set feet
  sigmaRun: 0.030, sigmaPressure: 0.030, sigmaTired: 0.022, sigmaWeak: 0.016,
  sigmaTurn: 0.034, sigmaOver: 0.022, sigmaFar: 0.0012, sigmaSkill: 0.026,
  setSpeed: 2.6, setRoom: 2.6, setAcc: 0.68, setPow: 1.07,
  sideV: 1.04, underV: 0.98, bounceV: 0.96,
  sideRead: 0.012, underRead: 0.022, bounceRead: 0.034,
  quickV: 0.86, quickSigma: 0.014,
  diveRange: 5.2,
  smother: 0.22, smotherR: 1.45,   // chance a tight defender gets a stick on the release
};

export const PASS = {
  release: 0.07, dur: 0.32,
  vMin: 17, vMax: 27, lobV: 11,
  sigma: 0.016, sigmaPressure: 0.022, sigmaRun: 0.011, sigmaSkill: 0.02,
  catchR: 1.3, catchH: 3.0, humanCatchBonus: 0.15,
  catchBase: 0.992, catchPressure: 0.25, catchSkill: 0.05,
  pickR: 1.0, pickRPole: 1.35, pickBase: 0.26, pickAct: 0.5, pickReact: 0.2,
};

export const CHECK = {
  poke: { wind: 0.09, act: 0.12, rec: 0.30, base: 0.125, foul: 0.014, reach: 0.0, cost: 0.03 },
  slap: { wind: 0.13, act: 0.14, rec: 0.46, base: 0.23, foul: 0.1, reach: -0.1, cost: 0.05 },
  lift: { wind: 0.08, act: 0.30, rec: 0.26, base: 0.10, foul: 0.05, reach: -0.25, cost: 0.03 },
  body: { wind: 0.10, act: 0.24, rec: 0.55, base: 0.36, foul: 0.05, reach: 0, cost: 0.12 },
  reachShort: 1.55, reachPole: 2.25, reachBody: 1.12,
  guardMul: 0.42,       // protecting the stick
  chargeMul: 1.75,      // winding up exposes the stick
  dodgeMul: 0.7,
  catchMul: 1.5,
  behindFoul: 4.5,
  looseRadius: 5,       // legal body contact range around the ball
};

export const GROUND = { reach: 1.05, base: 0.64, skill: 0.32, crowd: 0.1, timed: 0.2, retry: 0.26, maxSpeed: 17 };

export const GOALIE = {
  arc: 1.25, speed: 5.6, accel: 26,
  react: 0.155, reactSkill: 0.065, reactJit: 0.05,
  stick: 5.0, stickSkill: 2.6,
  reach: 1.28,          // furthest the stick head gets from the chest
  catchIn: 0.26, catchOut: 1.04, bodyIn: 0.3, bodyOut: 0.92,
  holdMax: 3.6, heat: 0.5,          // a truly hard shot can beat even a good read
  screen: 0.06,
};

export const FACEOFF = {
  setMin: 0.9, setMax: 1.9, window: 0.75, clampTime: 0.55,
  counter: 0.13, rating: 0.12, noise: 0.05, cleanMargin: 0.17,
  tellTruth: 0.72,
};

export interface Skill { name: string; react: number; noise: number; checkRate: number; vision: number; slide: number; faceoff: number; patience: number }
/** Difficulty only changes how quickly and how well the AI thinks. Bodies and sticks are equal. */
export const SKILL: Skill[] = [
  { name: 'Freshman', react: 0.52, noise: 1.9, checkRate: 0.45, vision: 0.55, slide: 0.62, faceoff: 0.40, patience: 0.55 },
  { name: 'Varsity', react: 0.34, noise: 1.25, checkRate: 0.75, vision: 0.78, slide: 0.36, faceoff: 0.30, patience: 0.85 },
  { name: 'All-Conference', react: 0.23, noise: 0.85, checkRate: 1.0, vision: 0.92, slide: 0.2, faceoff: 0.235, patience: 1 },
  { name: 'All-American', react: 0.15, noise: 0.5, checkRate: 1.15, vision: 1, slide: 0.1, faceoff: 0.19, patience: 1.08 },
];

export interface WeatherDef { name: string; grip: number; bounce: number; roll: number; ballSlip: number }
export const WEATHER: Record<string, WeatherDef> = {
  clear: { name: 'Clear', grip: 1, bounce: 1, roll: 1, ballSlip: 0 },
  overcast: { name: 'Overcast', grip: 1, bounce: 1, roll: 1, ballSlip: 0 },
  rain: { name: 'Rain', grip: 0.86, bounce: 0.86, roll: 0.75, ballSlip: 0.03 },
  snow: { name: 'Snow', grip: 0.84, bounce: 0.7, roll: 1.5, ballSlip: 0.02 },
};
export type WeatherId = 'clear' | 'overcast' | 'rain' | 'snow';

export const AI = {
  thinkEvery: 6,        // ticks between plan updates
  minSpacing: 5.5,
  shootAt: 0.38,        // xG needed to shoot with a full shot clock
  shootAtLate: 0.07,
  passMargin: 0.07,
};
