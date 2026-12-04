import type { Hazard } from './model';
import type { ClassId, ClassSpec, Condition, EnemyId, EnemySpec } from './types';

export const CLASSES_DATA: Record<ClassId, ClassSpec> = {
  guerreiro: {
    name: 'Guerreiro', role: 'Vanguarda', description: 'Abre caminho com golpes largos e encara a horda de perto.', color: '#e8b76b', icon: '⚔',
    hp: 128, speed: 236, armor: .15,
    attack: { name: 'Corte amplo', damage: 31, cooldown: .46, range: 118, icon: '╱' },
    skill: { name: 'Ruptura', description: 'Um impacto circular repele e atordoa os inimigos próximos.', damage: 54, cooldown: 6.4, range: 184, icon: '✷' },
  },
  arqueira: {
    name: 'Arqueira', role: 'Precisão', description: 'Mantém distância e atravessa fileiras com flechas precisas.', color: '#94c5a4', icon: '➶',
    hp: 100, speed: 255, armor: .05,
    attack: { name: 'Disparo rápido', damage: 24, cooldown: .29, range: 710, icon: '➶' },
    skill: { name: 'Flecha espectral', description: 'Uma flecha larga perfura toda a fileira à sua frente.', damage: 72, cooldown: 5.6, range: 970, icon: '⟶' },
  },
  mago: {
    name: 'Mago', role: 'Controle', description: 'Agrupa a horda e detona orbes que atingem toda a área.', color: '#c19bf4', icon: '✧',
    hp: 94, speed: 238, armor: .04,
    attack: { name: 'Orbe fúnebre', damage: 39, cooldown: .59, range: 640, icon: '◉' },
    skill: { name: 'Poço astral', description: 'Abre um vórtice que puxa e fere inimigos antes de explodir.', damage: 65, cooldown: 7.1, range: 510, icon: '✧' },
  },
  ladina: {
    name: 'Ladina', role: 'Mobilidade', description: 'Abre distância na esquiva e volta com três adagas.', color: '#ed9da7', icon: '❖',
    hp: 107, speed: 273, armor: .07,
    attack: { name: 'Três lâminas', damage: 15, cooldown: .32, range: 265, icon: '⟋' },
    skill: { name: 'Passo sombrio', description: 'Avança na direção da mira, atravessa a horda e golpeia o trajeto.', damage: 69, cooldown: 5.1, range: 235, icon: '❖' },
  },
};

export const ENEMIES: Record<EnemyId, EnemySpec> = {
  carcaca: { name: 'Carcaça', hp: 38, speed: 82, damage: 11, radius: 15, cost: 2, waveLimit: 13, color: '#d7a37d', behavior: 'chase' },
  ariete: { name: 'Ariete', hp: 73, speed: 91, damage: 16, radius: 24, cost: 4, waveLimit: 4, color: '#f2a265', behavior: 'rush' },
  vigia: { name: 'Vigia do Véu', hp: 50, speed: 71, damage: 13, radius: 18, cost: 4, waveLimit: 4, color: '#bb88f8', behavior: 'ranged' },
  acólito: { name: 'Acólito', hp: 64, speed: 77, damage: 9, radius: 18, cost: 5, waveLimit: 2, color: '#75ccb4', behavior: 'support' },
  guardiao: { name: 'Sentinela', hp: 440, speed: 91, damage: 20, radius: 34, cost: 13, waveLimit: 1, color: '#e7b471', behavior: 'boss' },
  arauto: { name: 'Arauto do Abismo', hp: 2560, speed: 84, damage: 21, radius: 43, cost: 27, waveLimit: 1, color: '#d49aff', behavior: 'boss' },
};

export const CONDITIONS: Record<Condition, { name: string; description: string; cost: number; incompatible: EnemyId[] }> = {
  fendas: { name: 'Fendas errantes', description: 'Círculos se rompem no chão. Desloque-se quando o contorno fechar.', cost: 6, incompatible: ['ariete'] },
  eclipse: { name: 'Eclipse', description: 'A arena escurece e uma faixa perigosa varre seu último trajeto.', cost: 7, incompatible: ['vigia'] },
  brasas: { name: 'Chuva de brasas', description: 'Dois impactos são marcados ao redor de você.', cost: 7, incompatible: ['ariete'] },
  ressonancia: { name: 'Ressonância', description: 'Anéis de energia irradiam de um ponto marcado na arena.', cost: 8, incompatible: ['vigia'] },
};

export type AttackPattern = Pick<Hazard, 'shape' | 'action' | 'radius' | 'width' | 'label'> & {
  delay: number; place: 'self' | 'target' | 'flank';
};

export const ENEMY_ATTACKS = {
  chase: { shape: 'fan', action: 'hit', radius: 59, width: 1, label: 'Garra', delay: .46, place: 'self', cooldown: 1.32, color: '#ff9d8c' },
  rush: { shape: 'line', action: 'charge', radius: 356, width: 29, label: 'Investida', delay: .78, place: 'self', cooldown: 3.28, color: '#ffa779' },
  ranged: { shape: 'fan', action: 'bolts', radius: 310, width: .13, label: 'Dardo do Véu', delay: .64, place: 'self', cooldown: 2.35, color: '#ff8db5' },
  support: { shape: 'circle', action: 'heal', radius: 162, width: 0, label: 'Rito de cura', delay: .77, place: 'self', cooldown: 4.4, color: '#81dec2' },
} as const satisfies Record<string, AttackPattern & { cooldown: number; color: string }>;

const ECLIPSE: AttackPattern = { shape: 'circle', action: 'hit', radius: 126, width: 0, label: 'Eclipse marcado', delay: 1.02, place: 'target' };
const CHARGE: AttackPattern = { shape: 'line', action: 'charge', radius: 470, width: 48, label: 'Investida', delay: .96, place: 'self' };
const SHARDS: AttackPattern = { shape: 'fan', action: 'bolts', radius: 422, width: .69, label: 'Estilhaços', delay: .93, place: 'self' };
const HAMMER: AttackPattern = { shape: 'circle', action: 'hit', radius: 126, width: 0, label: 'Martelo sepulcral', delay: .94, place: 'self' };

type BossSpec = { phaseAt: number; cooldown: number; secondCooldown: number; attacks: AttackPattern[][]; second: AttackPattern[][] };
export const BOSSES: Record<'guardiao' | 'arauto', BossSpec> = {
  guardiao: { phaseAt: 0, cooldown: 2.58, secondCooldown: 2.16, attacks: [[HAMMER], [CHARGE], [SHARDS]], second: [] },
  arauto: {
    phaseAt: .51, cooldown: 2.58, secondCooldown: 2.16,
    attacks: [[ECLIPSE], [CHARGE], [SHARDS]],
    second: [
      [{ shape: 'ring', action: 'hit', radius: 232, width: 91, label: 'Ruptura do Véu', delay: 1.13, place: 'self' }],
      [{ ...ECLIPSE, label: 'Eclipse duplo', radius: 113, delay: .91 },
       { ...ECLIPSE, label: 'Eclipse duplo', radius: 100, delay: 1.19, place: 'flank' }],
      [{ ...CHARGE, delay: .78 }],
      [{ shape: 'ring', action: 'crown', radius: 178, width: 63, label: 'Coroa de espinhos', delay: 1.05, place: 'self' }],
    ],
  },
};

export const ARENA = {
  width: 1200, height: 780,
  bounds: { x: 55, y: 53, right: 1145, bottom: 727 },
  pillars: [
    { x: 151, y: 143, r: 31 }, { x: 1049, y: 143, r: 31 },
    { x: 151, y: 637, r: 31 }, { x: 1049, y: 637, r: 31 },
    { x: 339, y: 238, r: 24 }, { x: 861, y: 542, r: 24 },
  ],
};
export const BALANCE = {
  waveHeal: .17, checkpointHeal: .12, heartHeal: .16, spawnMin: 235,
  dodgeSpeed: 725, dodgeCd: 1.42, dodgeTime: .22, attackBuffer: .15,
  cap: { enemies: 28, hostile: 84, friendly: 72, zones: 9, hearts: 11, events: 128 },
  infinite: { budgetStart: 39, budgetGain: 31, budgetScale: 82, hpGain: 1.13, damageGain: .49, speedGain: .16, cadenceGain: .13, curveScale: 95 },
};
