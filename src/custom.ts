import { MAX_WAVE } from './math';
import { getStats, level, offerRewards, TEMPORARY, UPGRADES, UPGRADES_BY_ID } from './rewards';
import { isRewardWave, newRun } from './sim';
import type { Build, ClassId, Save } from './types';
import { CAMPAIGN } from './waves';

export type CustomSetup = { wave: number; classId: ClassId; build: Build };

export const validCustomWave = (wave: number) => Number.isSafeInteger(wave) && wave >= 1 && wave <= MAX_WAVE;
export const customBudget = (wave: number) => validCustomWave(wave) ? wave - (wave > CAMPAIGN.length ? 2 : 1) : 0;
export const buildCost = (build: Build) => Object.values(build).reduce((sum, ranks) => sum + ranks, 0);
export const customUpgrades = (classId: ClassId) => UPGRADES.filter(u => !u.for || u.for === classId);

export function allowedCustomRank(setup: CustomSetup, id: string): number {
  const upgrade = Object.hasOwn(UPGRADES_BY_ID, id) ? UPGRADES_BY_ID[id] : undefined;
  if (!upgrade || (upgrade.for && upgrade.for !== setup.classId) || id === 'balsamo') return 0;
  const { wave, classId, build } = setup;
  const budget = customBudget(wave) - buildCost(build) + level(build, id);
  if (budget <= 0) return 0;
  if (!TEMPORARY.includes(id)) return Math.min(upgrade.cap, budget);

  // Consumíveis de uma onda só podem vir da recompensa imediatamente anterior.
  if (!isRewardWave(wave - 1) || TEMPORARY.some(other => other !== id && level(build, other))) return 0;
  const previous = { ...build };
  delete previous[id];
  const hp = getStats(classId, previous).hp;
  return offerRewards(0, wave - 1, classId, previous, hp).includes(id) ? 1 : 0;
}

export function customError(setup: CustomSetup): string {
  if (!validCustomWave(setup.wave)) return 'Escolha um número inteiro de onda dentro do intervalo.';
  if (buildCost(setup.build) > customBudget(setup.wave)) return 'Remova níveis de melhoria para caber no limite desta onda.';
  for (const [id, ranks] of Object.entries(setup.build)) {
    if (!Number.isInteger(ranks) || ranks < 1 || ranks > allowedCustomRank(setup, id)) {
      return 'Ajuste as melhorias indisponíveis para esta classe, onda ou build.';
    }
  }
  return '';
}

export function createCustomRun(setup: CustomSetup, seed: number): Save | null {
  if (customError(setup)) return null;
  const { classId, wave, build } = setup;
  return { ...newRun(seed, classId), wave, build: { ...build }, hp: getStats(classId, build).hp };
}
