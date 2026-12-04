export const CLASSES = ['guerreiro', 'arqueira', 'mago', 'ladina'] as const;
export type ClassId = typeof CLASSES[number];
export type EnemyId = 'carcaca' | 'ariete' | 'vigia' | 'acólito' | 'guardiao' | 'arauto';
export type Mode = 'campanha' | 'infinito';
export type Condition = 'fendas' | 'eclipse' | 'brasas' | 'ressonancia';
export type Vec = { x: number; y: number };
export type Input = {
  move: Vec; aim: Vec | null; attack: boolean; skill: boolean; dodge: boolean;
};
export type ClassSpec = {
  name: string; role: string; description: string; color: string; icon: string;
  hp: number; speed: number; armor: number;
  attack: { name: string; damage: number; cooldown: number; range: number; icon: string };
  skill: { name: string; description: string; damage: number; cooldown: number; range: number; icon: string };
};
export type EnemySpec = {
  name: string; hp: number; speed: number; damage: number; radius: number;
  cost: number; waveLimit: number; color: string; behavior: 'chase' | 'rush' | 'ranged' | 'support' | 'boss';
};
export type Spawn = { at: number; id: EnemyId; elite?: boolean };
export type WavePlan = {
  index: number; title: string; objective: string; tip: string;
  queue: Spawn[]; budget: number; liveCap: number; condition?: Condition; boss: boolean;
  hp: number; damage: number; speed: number; cadence: number;
};
export type Build = Record<string, number>;
export type PlayerStats = {
  hp: number; damage: number; speed: number; armor: number; attackCd: number; skillCd: number;
  dashCd: number; dodgeTime: number; range: number; area: number; heal: number; drain: number;
};
export type Summary = {
  elapsed: number; kills: number; damage: number; dodges: number; cycles: number;
  bestCycle: { index: number; seconds: number; health: number } | null;
  cycleStart: number; discoveries: string[];
};
export type Save = {
  version: 1; seed: number; classId: ClassId; wave: number; phase: 'ready' | 'reward' | 'victory';
  hp: number; build: Build; summary: Summary; options: string[];
};
export type RecordEntry = { wave: number; cleared: boolean; kills: number; cycles: number; seconds: number; bestCycle: Summary['bestCycle'] };
export type Preferences = { volume: number; shake: boolean; flashes: boolean; particles: boolean; autoAim: boolean };
