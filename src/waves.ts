import { BALANCE, CONDITIONS, ENEMIES } from './data';
import { bend, clamp, cycleOf, cycleSlot, rng, safeWave, waveSeed } from './math';
import type { Condition, EnemyId, Spawn, WavePlan } from './types';

type Group = readonly [id: EnemyId, count: number, elite?: boolean];
type Encounter = { title: string; groups: readonly Group[]; tip: string; liveCap?: number; condition?: Condition; boss?: boolean };
const C = 'carcaca', A = 'ariete', V = 'vigia', S = 'acólito', G = 'guardiao';
export const CAMPAIGN: readonly Encounter[] = [
  { title: 'O primeiro chamado', groups: [[C, 6]], tip: 'Mova-se e experimente o alcance do seu ataque.', liveCap: 4 },
  { title: 'Passos entre as lápides', groups: [[C, 7], [A, 1]], tip: 'Quando o Ariete marcar uma faixa, esquive para o lado.', liveCap: 5 },
  { title: 'Olhos na névoa', groups: [[V, 2], [C, 7]], tip: 'Vigias disparam de longe. Aproxime-se entre os projéteis.', liveCap: 6 },
  { title: 'A primeira fenda', groups: [[C, 7], [A, 2], [V, 1]], tip: 'O contorno se fecha antes do impacto. Saia da área.', condition: 'fendas', liveCap: 6 },
  { title: 'Sentinela do limiar', groups: [[C, 5], [V, 2], [G, 1]], tip: 'Quando a Sentinela erguer o martelo, abra distância.', boss: true, liveCap: 6 },
  { title: 'O coro esquecido', groups: [[C, 7], [V, 2], [S, 1]], tip: 'Acólitos curam aliados. O círculo verde revela sua posição.', liveCap: 7 },
  { title: 'A procissão', groups: [[C, 8], [A, 3], [S, 2], [V, 2]], tip: 'Guarde sua habilidade para abrir uma rota de fuga.', liveCap: 8 },
  { title: 'Entre os túmulos', groups: [[C, 8], [A, 2], [C, 1, true]], tip: 'Inimigos com coroa dourada são elites. Derrube-os para recuperar vida.', liveCap: 7 },
  { title: 'Véu partido', groups: [[C, 7], [V, 4], [S, 2], [A, 2]], tip: 'Circule pela arena para alinhar inimigos atrás de você.', liveCap: 9 },
  { title: 'A forja do crepúsculo', groups: [[C, 7], [A, 2], [S, 1], [G, 1]], tip: 'A investida da Sentinela deixa uma janela para atacar.', boss: true, liveCap: 7 },
  { title: 'Círculos de cinza', groups: [[C, 8], [V, 3], [S, 1]], tip: 'As brasas caem em dois pontos marcados. Mantenha uma saída livre.', condition: 'brasas', liveCap: 8 },
  { title: 'Sangue nas pedras', groups: [[A, 4], [C, 8], [S, 2], [V, 2], [C, 1, true]], tip: 'Elimine o suporte antes de encarar os elites.', liveCap: 10 },
  { title: 'O silêncio do vale', groups: [[C, 10], [S, 1], [A, 1]], tip: 'Recolha essências verdes para recuperar vida.', liveCap: 7 },
  { title: 'Lanternas apagadas', groups: [[V, 4], [C, 9], [A, 3], [S, 2]], tip: 'Corte a faixa marcada na perpendicular para sair mais rápido.', condition: 'eclipse', liveCap: 9 },
  { title: 'A guarda interior', groups: [[C, 8], [V, 3], [S, 2], [G, 1, true]], tip: 'A Sentinela de elite resiste a empurrões. Aproveite a recuperação entre golpes.', boss: true, liveCap: 9 },
  { title: 'Ressonância profana', groups: [[C, 10], [A, 3], [S, 2], [C, 2, true]], tip: 'Os anéis deixam aberturas. Atravesse antes de ficar cercado.', condition: 'ressonancia', liveCap: 10 },
  { title: 'Honras aos mortos', groups: [[V, 4], [C, 10], [S, 2], [A, 3], [V, 1, true]], tip: 'Revezar ataque e esquiva é mais seguro que correr em linha reta.', liveCap: 10 },
  { title: 'A última procissão', groups: [[C, 12], [A, 4], [V, 3], [S, 2], [C, 2, true]], tip: 'Empurre a linha de frente e avance sobre os conjuradores.', liveCap: 11 },
  { title: 'Vigília final', groups: [[C, 8], [V, 2], [A, 2]], tip: 'Prepare a build. O Arauto aguarda depois desta onda.', liveCap: 8 },
  { title: 'O Arauto do Abismo', groups: [['arauto', 1]], tip: 'Leia cada aviso e ataque durante a recuperação do Arauto.', boss: true, liveCap: 4 },
];

const FAMILIES = (Object.keys(ENEMIES) as EnemyId[]).filter(id => ENEMIES[id].behavior !== 'boss');
const CONDITIONS_ORDER: readonly Condition[] = ['fendas', 'eclipse', 'brasas', 'ressonancia'];
const COST_ELITE = 3;
export function threatCost(entry: Pick<Spawn, 'id' | 'elite'>): number {
  return ENEMIES[entry.id].cost + (entry.elite ? COST_ELITE : 0);
}
function queueFor(groups: readonly Group[], random: () => number, interval: number): Spawn[] {
  const remaining = groups.map(([id, count, elite]) => ({ id, count, elite }));
  const queue: Spawn[] = [];
  let at = .12;
  while (remaining.length) {
    const bossIndex = remaining.findIndex(row => ENEMIES[row.id].behavior === 'boss');
    const optional = remaining.length - (bossIndex >= 0 ? 1 : 0);
    let i = 0;
    if (optional) {
      i = queue.length < 2 ? 0 : Math.floor(random() * optional);
      if (bossIndex >= 0 && i >= bossIndex) i++;
    }
    const row = remaining[i];
    queue.push({ at, id: row.id, elite: row.elite });
    if (--row.count === 0) remaining.splice(i, 1);
    at += interval * (.72 + random() * .55);
  }
  return queue;
}

export function makeWave(seed: number, index: number): WavePlan {
  index = safeWave(index);
  const random = rng(waveSeed(seed, index, 41));
  if (index <= 20) {
    const entry = CAMPAIGN[index - 1];
    const queue = queueFor(entry.groups, random, .89 - .023 * index);
    return {
      ...entry, index, queue, boss: !!entry.boss, liveCap: entry.liveCap ?? 8,
      objective: entry.boss ? 'Derrote o guardião da onda' : 'Elimine a horda',
      budget: queue.reduce((sum, spawn) => sum + threatCost(spawn), 0),
      hp: 1 + .036 * (index - 1), damage: 1 + .017 * (index - 1),
      speed: 1 + .004 * (index - 1), cadence: 1 - .005 * (index - 1),
    };
  }
  return generateInfinite(seed, index, random);
}

function generateInfinite(seed: number, index: number, random: () => number): WavePlan {
  const slot = cycleSlot(index);
  const cycle = cycleOf(index);
  const curve = BALANCE.infinite;
  const progress = bend(index - 21, curve.curveScale);
  const budget = Math.round(curve.budgetStart + curve.budgetGain * bend(index - 21, curve.budgetScale) + [0, -7, 8, 5, 12][slot]);
  const poolSize = FAMILIES.length;
  const offset = waveSeed(seed, 21, 65) % poolSize;
  const history = [1, 2].map(back => FAMILIES[(offset + (index - 21 - back + poolSize) % poolSize) % poolSize]);
  const leading = FAMILIES[(offset + (index - 21) % poolSize) % poolSize];
  const condition = slot === 3 ? CONDITIONS_ORDER[(offset + (cycle - 1) % 4) % 4] : undefined;
  const boss = slot === 4;
  const bossId = cycle % 3 === 0 ? 'arauto' : 'guardiao';
  const incompatible = condition ? CONDITIONS[condition].incompatible : [];
  const families = FAMILIES.filter(id => !incompatible.includes(id));
  const counts: Partial<Record<EnemyId, number>> = {};
  const groups: Group[] = [];
  const eliteLimit = slot === 2 ? 2 + Math.floor(progress * 2) : slot === 4 ? 1 : 0;
  let remaining = budget - (condition ? CONDITIONS[condition].cost : 0) - (boss ? threatCost({ id: bossId, elite: true }) : 0);
  for (let i = 0; i < eliteLimit; i++) {
    const choices = families.filter(id => ENEMIES[id].behavior !== 'support' && (counts[id] ?? 0) < Math.min(2, ENEMIES[id].waveLimit) && threatCost({ id, elite: true }) <= remaining);
    if (!choices.length) break;
    const id = choices[Math.floor(random() * choices.length)];
    groups.push([id, 1, true]);
    counts[id] = (counts[id] ?? 0) + 1;
    remaining -= threatCost({ id, elite: true });
  }
  while (remaining >= 2 && groups.length < 26) {
    const choices = families.filter(id => (counts[id] ?? 0) < ENEMIES[id].waveLimit && ENEMIES[id].cost <= remaining);
    if (!choices.length) break;
    const weighted = choices.flatMap(id => Array.from({ length: id === leading ? 4 : history.includes(id) ? 1 : 2 }, () => id));
    const id = weighted[Math.floor(random() * weighted.length)];
    counts[id] = (counts[id] ?? 0) + 1;
    groups.push([id, 1]);
    remaining -= ENEMIES[id].cost;
  }
  if (boss) groups.push([bossId, 1, true]);
  const title = ['Ecos da vigília', 'Trégua inquieta', 'A caçada dos coroados', condition ? CONDITIONS[condition].name : '', 'Guardião do ciclo'][slot];
  const queue = queueFor(groups, random, .72 - progress * .17);
  return {
    index, title, queue, budget, condition, boss,
    objective: boss ? 'Derrube o guardião e encerre o ciclo' : slot === 2 ? 'Elimine os inimigos de elite' : 'Elimine a horda',
    tip: condition ? CONDITIONS[condition].description : boss ? 'A pausa depois de cada golpe é sua janela de ataque.' : 'Observe o campo e recolha essências entre os ataques.',
    liveCap: clamp(Math.round(8 + 4 * progress + [0, -2, 1, 0, -1][slot]), 5, BALANCE.cap.enemies),
    hp: 1.7 + curve.hpGain * progress,
    damage: 1.32 + curve.damageGain * progress,
    speed: 1.08 + curve.speedGain * progress,
    cadence: .91 - curve.cadenceGain * progress,
  };
}
