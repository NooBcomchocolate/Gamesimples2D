import { boundedAdd, finite, MAX_WAVE, modeOf } from './math';
import { getStats, SYNERGIES, UPGRADES_BY_ID } from './rewards';
import { emptySummary } from './sim';
import { CLASSES } from './types';
import type { Build, ClassId, Mode, Preferences, RecordEntry, Save, Summary } from './types';

export const KEYS = { save: 'vigilia:v1:checkpoint', ranks: 'vigilia:v1:recordes', preferences: 'vigilia:v1:preferencias' };
export type Ranks = Partial<Record<Mode, Partial<Record<ClassId, RecordEntry>>>>;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const valueBetween = (v: unknown, lower: number, upper: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lower && v <= upper;
const whole = (v: unknown, lower: number, upper: number): v is number => valueBetween(v, lower, upper) && Number.isSafeInteger(v);
const count = (v: unknown) => Math.floor(finite(v, 0, 0, MAX_WAVE));
function put(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
export function clearCheckpoint(): void {
  try { localStorage.removeItem(KEYS.save); } catch { /* storage unavailable */ }
}
function cleanCycle(v: unknown): Summary['bestCycle'] {
  if (!isObject(v) || !whole(v.index, 1, MAX_WAVE) || !valueBetween(v.seconds, 0, MAX_WAVE) || !valueBetween(v.health, 0, 1)) return null;
  return { index: v.index, seconds: v.seconds, health: v.health };
}
function cleanSummary(v: unknown): Summary | null {
  if (!isObject(v) || !whole(v.kills, 0, MAX_WAVE) || !valueBetween(v.elapsed, 0, MAX_WAVE) || !Array.isArray(v.discoveries)) return null;
  return {
    ...emptySummary(), elapsed: v.elapsed, kills: v.kills,
    damage: finite(v.damage, 0, 0, MAX_WAVE), dodges: count(v.dodges), cycles: count(v.cycles),
    bestCycle: cleanCycle(v.bestCycle), cycleStart: finite(v.cycleStart, v.elapsed, 0, v.elapsed),
    discoveries: Object.keys(SYNERGIES).filter(key => v.discoveries instanceof Array && v.discoveries.includes(key)),
  };
}
export function parseCheckpoint(raw: string): Save | null {
  if (raw.length > 10000) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!isObject(v) || v.version !== 1 || !whole(v.wave, 1, MAX_WAVE) || !whole(v.seed, 0, 0xffffffff)
      || !CLASSES.includes(v.classId as ClassId) || (v.phase !== 'ready' && v.phase !== 'reward' && v.phase !== 'victory')
      || !isObject(v.build) || !Array.isArray(v.options)) return null;
    if (v.phase === 'victory' && v.wave !== 20 && v.wave !== MAX_WAVE) return null;
    if (v.phase === 'reward' && v.wave === 1) return null;
    const id = v.classId as ClassId;
    const build: Build = {};
    for (const [key, rank] of Object.entries(v.build)) {
      const upgrade = Object.hasOwn(UPGRADES_BY_ID, key) ? UPGRADES_BY_ID[key] : undefined;
      if (!upgrade || (upgrade.for && upgrade.for !== id) || !whole(rank, 1, upgrade.cap) || key === 'balsamo') return null;
      build[key] = rank;
    }
    const validOptions = v.options.every(key => typeof key === 'string' && Object.hasOwn(UPGRADES_BY_ID, key)
      && (!UPGRADES_BY_ID[key].for || UPGRADES_BY_ID[key].for === id) && (build[key] ?? 0) < UPGRADES_BY_ID[key].cap);
    if (v.phase === 'reward' ? !validOptions || v.options.length !== 3 || new Set(v.options).size !== 3 : v.options.length !== 0) return null;
    const summary = cleanSummary(v.summary);
    if (!summary || !valueBetween(v.hp, 0.001, getStats(id, build).hp)) return null;
    return { version: 1, seed: v.seed, classId: id, wave: v.wave, phase: v.phase, hp: v.hp, summary, build, options: v.options };
  } catch { return null; }
}
export function readCheckpoint(): { save: Save | null; corrupt: boolean } {
  try {
    const raw = localStorage.getItem(KEYS.save);
    if (raw === null) return { save: null, corrupt: false };
    const save = parseCheckpoint(raw);
    if (!save) clearCheckpoint();
    return { save, corrupt: !save };
  } catch { return { save: null, corrupt: false }; }
}
export const writeCheckpoint = (save: Save) => put(KEYS.save, save);
export function preferences(): Preferences {
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaults = { volume: .42, shake: !reduced, flashes: !reduced, particles: !reduced, autoAim: true };
  try {
    const raw = JSON.parse(localStorage.getItem(KEYS.preferences) ?? '{}');
    if (!isObject(raw)) return defaults;
    return {
      volume: finite(raw.volume, defaults.volume, 0, 1),
      shake: typeof raw.shake === 'boolean' ? raw.shake : defaults.shake,
      flashes: typeof raw.flashes === 'boolean' ? raw.flashes : defaults.flashes,
      particles: typeof raw.particles === 'boolean' ? raw.particles : defaults.particles,
      autoAim: typeof raw.autoAim === 'boolean' ? raw.autoAim : true,
    };
  } catch { return defaults; }
}
export const writePreferences = (pref: Preferences) => put(KEYS.preferences, pref);
export function readRanks(): Ranks {
  const ranks: Ranks = {};
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEYS.ranks) ?? '{}');
    if (!isObject(v)) return ranks;
    for (const mode of ['campanha', 'infinito'] as const) {
      const candidates = v[mode];
      if (!isObject(candidates)) continue;
      const rows: Partial<Record<ClassId, RecordEntry>> = {};
      ranks[mode] = rows;
      for (const id of CLASSES) {
        const r = candidates[id];
        if (isObject(r) && whole(r.wave, 1, MAX_WAVE)) {
          rows[id] = { wave: r.wave, cleared: r.cleared === true, kills: count(r.kills), cycles: count(r.cycles), seconds: finite(r.seconds, 0, 0, MAX_WAVE), bestCycle: cleanCycle(r.bestCycle) };
        }
      }
    }
  } catch { /* use any valid entries read so far */ }
  return ranks;
}
export function recordWave(id: ClassId, wave: number, summary: Summary, cleared: boolean): void {
  const mode = modeOf(wave);
  const ranks = readRanks(), rows = ranks[mode] ?? {};
  const previous = rows[id];
  const newBest = summary.bestCycle && (!previous?.bestCycle || summary.bestCycle.seconds < previous.bestCycle.seconds)
    ? summary.bestCycle : previous?.bestCycle ?? null;
  const seconds = Math.round(boundedAdd(0, summary.elapsed));
  const improves = !previous || wave > previous.wave ||
    (wave === previous.wave && ((cleared && !previous.cleared) || (cleared === previous.cleared && seconds < previous.seconds)));
  rows[id] = {
    wave: improves ? wave : previous.wave,
    cleared: improves ? cleared : previous.cleared,
    seconds: improves ? seconds : previous.seconds,
    kills: Math.max(previous?.kills ?? 0, summary.kills),
    cycles: Math.max(previous?.cycles ?? 0, summary.cycles),
    bestCycle: newBest,
  };
  ranks[mode] = rows;
  put(KEYS.ranks, ranks);
}
