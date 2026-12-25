// Player preferences and saved data. Storage can be missing (private windows, sandboxed frames), so every access is guarded.
export type Action = 'up' | 'down' | 'left' | 'right' | 'sprint' | 'shoot' | 'pass' | 'lob' | 'dodge' | 'protect' | 'fake' | 'pick' | 'hands' | 'style' | 'switch' | 'body' | 'lift' | 'slide'
  | 'icon1' | 'icon2' | 'icon3' | 'icon4' | 'icon5' | 'icon6' | 'camera' | 'pause' | 'debug';
export const ACTIONS: { id: Action; label: string; group: string }[] = [
  { id: 'up', label: 'Move up', group: 'Move' }, { id: 'down', label: 'Move down', group: 'Move' }, { id: 'left', label: 'Move left', group: 'Move' }, { id: 'right', label: 'Move right', group: 'Move' }, { id: 'sprint', label: 'Sprint', group: 'Move' },
  { id: 'shoot', label: 'Shoot (hold) / poke / scoop', group: 'With the ball' }, { id: 'pass', label: 'Pass / slap check', group: 'With the ball' }, { id: 'lob', label: 'Lob pass', group: 'With the ball' }, { id: 'dodge', label: 'Dodge', group: 'With the ball' }, { id: 'protect', label: 'Protect stick / breakdown stance / box out', group: 'With the ball' }, { id: 'fake', label: 'Fake', group: 'With the ball' }, { id: 'hands', label: 'Switch hands', group: 'With the ball' }, { id: 'style', label: 'Change shot style', group: 'With the ball' }, { id: 'pick', label: 'Call for a pick', group: 'With the ball' },
  { id: 'switch', label: 'Switch player', group: 'On defense' }, { id: 'body', label: 'Body check / intercept', group: 'On defense' }, { id: 'lift', label: 'Lift check', group: 'On defense' }, { id: 'slide', label: 'Call for a slide', group: 'On defense' },
  { id: 'icon1', label: 'Pass to attack 1', group: 'Icon passing' }, { id: 'icon2', label: 'Pass to attack 2', group: 'Icon passing' }, { id: 'icon3', label: 'Pass to attack 3', group: 'Icon passing' }, { id: 'icon4', label: 'Pass to midfield 1', group: 'Icon passing' }, { id: 'icon5', label: 'Pass to midfield 2', group: 'Icon passing' }, { id: 'icon6', label: 'Pass to midfield 3', group: 'Icon passing' },
  { id: 'camera', label: 'Change camera', group: 'Game' }, { id: 'pause', label: 'Pause', group: 'Game' }, { id: 'debug', label: 'Debug overlay', group: 'Game' },
];
/** Key codes, or Mouse0/1/2. */
export const KEYS: Record<Action, string[]> = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], sprint: ['ShiftLeft', 'ShiftRight'], shoot: ['KeyJ', 'Mouse0'], pass: ['KeyK', 'Mouse2'], lob: ['KeyL', 'Mouse1'], dodge: ['Space'], protect: ['KeyE'], fake: ['KeyF'], pick: ['KeyC'], hands: ['KeyX'], style: ['KeyR'],
  switch: ['KeyQ'], body: ['Space'], lift: ['KeyF'], slide: ['KeyC'], icon1: ['Digit1'], icon2: ['Digit2'], icon3: ['Digit3'], icon4: ['Digit4'], icon5: ['Digit5'], icon6: ['Digit6'], camera: ['KeyV'], pause: ['Escape', 'KeyP'], debug: ['Backquote'],
};
/** Standard gamepad button numbers. Sticks are fixed. */
export const PADS: Record<Action, number[]> = {
  up: [], down: [], left: [], right: [], sprint: [7], shoot: [2], pass: [0], lob: [3], dodge: [1], protect: [6], fake: [13], pick: [4], hands: [14], style: [12], switch: [4], body: [1], lift: [3], slide: [13], icon1: [], icon2: [], icon3: [], icon4: [], icon5: [], icon6: [], camera: [8], pause: [9], debug: [],
};
/** Actions that never apply at the same time may share a button. */
export const OFFENSE: Action[] = ['shoot', 'pass', 'lob', 'dodge', 'protect', 'fake', 'pick', 'hands', 'style'];
export const DEFENSE: Action[] = ['switch', 'body', 'lift', 'slide'];

export interface Settings {
  master: number; sfx: number; crowd: number; music: number; quality: number; camera: 'broadcast' | 'behind'; zoom: number; reduced: boolean; colorSafe: boolean; assist: boolean; manualGoalie: boolean; hints: boolean; aimSpeed: number; shake: number; replays: boolean; hudScale: number; autoQuality: boolean;
  keys: Record<Action, string[]>; pads: Record<Action, number[]>;
}
const reducedPref = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const defaults = (): Settings => ({ master: 0.8, sfx: 0.9, crowd: 0.7, music: 0.5, quality: 1, camera: 'broadcast', zoom: 1, reduced: reducedPref(), colorSafe: false, assist: true, manualGoalie: false, hints: true, aimSpeed: 1, shake: 1, replays: true, hudScale: 1, autoQuality: true, keys: structuredClone(KEYS), pads: structuredClone(PADS) });
const mem = new Map<string, string>();
export const store = {
  ok: true,
  get<T>(k: string): T | null { let s: string | null = null; try { s = localStorage.getItem('rivalry.' + k); } catch { this.ok = false; } s ??= mem.get(k) ?? null; if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } },
  set(k: string, v: unknown) { const s = JSON.stringify(v); mem.set(k, s); try { localStorage.setItem('rivalry.' + k, s); } catch { this.ok = false; } },
  del(k: string) { mem.delete(k); try { localStorage.removeItem('rivalry.' + k); } catch { this.ok = false; } },
};
const load = (): Settings => { const d = defaults(), s = store.get<Partial<Settings>>('settings') ?? {}; return { ...d, ...s, keys: { ...d.keys, ...s.keys }, pads: { ...d.pads, ...s.pads } }; };
export const settings: Settings = load();
export const save = () => store.set('settings', settings);
export const resetSettings = () => { Object.assign(settings, defaults()); save(); };
