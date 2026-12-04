import type { Vec } from './types';
export const TAU = Math.PI * 2;
export const MAX_WAVE = Number.MAX_SAFE_INTEGER;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const norm = (x: number, y: number): Vec => {
  const length = Math.hypot(x, y);
  return length > 0.0001 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
};
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const polar = (a: number, length = 1): Vec => ({ x: Math.cos(a) * length, y: Math.sin(a) * length });
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const bend = (n: number, scale: number) => -Math.expm1(-Math.max(0, n) / scale);
export function mix(value: number): number {
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return (value ^ (value >>> 15)) >>> 0;
}
export function waveSeed(seed: number, wave: number, salt = 0): number {
  return mix(seed ^ mix(wave >>> 0) ^ mix(Math.floor(wave / 4294967296) + salt));
}
export function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    return mix(state) / 4294967296;
  };
}
export const safeWave = (wave: number) => Number.isSafeInteger(wave) ? clamp(wave, 1, MAX_WAVE) : 1;
export const nextWave = (wave: number) => wave === MAX_WAVE ? MAX_WAVE : wave + 1;
export const modeOf = (wave: number) => wave <= 20 ? 'campanha' : 'infinito';
export const cycleOf = (wave: number) => wave <= 20 ? 0 : 1 + Math.floor((wave - 21) / 5);
export const cycleSlot = (wave: number) => (wave - 21) % 5;
export const finite = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
export const boundedAdd = (a: number, b: number) => Math.min(MAX_WAVE, a + b);
