import type { EnemyId, Vec } from './types';

export type Player = Vec & {
  hp: number; angle: number; moving: number; radius: number;
  attack: number; skill: number; dodge: number; dash: number; dashAngle: number; invuln: number;
  attackBuffer: number; skillBuffer: number; dashBuffer: number;
  recoil: number; hit: number; shield: number; shieldTime: number;
  afterDash: number; blinkHit: number[] | null; blinkDamage: number;
};
export type Enemy = Vec & {
  serial: number; id: EnemyId; elite: boolean; hp: number; maxHp: number;
  angle: number; radius: number; cooldown: number; stun: number; hurt: number; born: number;
  moving: number; dash: number; dashAngle: number; dashHit: boolean; burn: number; dot: number;
  phase: number; pattern: number; phaseTime: number; label: string; labelTime: number;
};
export type Missile = Vec & {
  vx: number; vy: number; life: number; range: number; traveled: number; damage: number;
  radius: number; pierce: number; kind: 'arrow' | 'spectral' | 'orb' | 'knife' | 'bolt' | 'ember';
  color: string; hits: number[];
};
export type Hazard = Vec & {
  shape: 'circle' | 'line' | 'fan' | 'ring';
  action: 'hit' | 'charge' | 'bolts' | 'crown' | 'heal' | 'arena';
  radius: number; width: number; angle: number; delay: number; total: number;
  damage: number; owner: number; color: string; label: string;
};
export type Tell = Vec & { id: EnemyId; elite: boolean; time: number; total: number };
export type Heart = Vec & { life: number; amount: number };
export type Vortex = Vec & { life: number; radius: number; damage: number; tick: number; power: number };
export type Effect = Vec & {
  type: 'attack' | 'impact' | 'hurt' | 'dodge' | 'death' | 'heal' | 'burst' | 'phase' | 'skill';
  color: string; size: number; angle?: number; value?: number; id?: EnemyId; text?: string;
};
