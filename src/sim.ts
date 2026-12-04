import { ARENA, BALANCE, CLASSES_DATA, ENEMIES } from './data';
import { conditionStep, materialize, stepEnemies } from './enemies';
import { segmentDistance, stepCombat, stepPlayer } from './combat';
import { boundedAdd, clamp, cycleOf, cycleSlot, distance, MAX_WAVE, nextWave, rng, TAU, waveSeed } from './math';
import type { Effect, Enemy, Hazard, Heart, Missile, Player, Tell, Vortex } from './model';
import { chooseUpgrade, getStats, level, offerRewards } from './rewards';
import { CAMPAIGN, makeWave } from './waves';
import type { Build, ClassId, Input, Save, Summary, Vec, WavePlan } from './types';

export const STEP = 1 / 60;
export const isRewardWave = (wave: number) => wave >= 1 && wave !== CAMPAIGN.length && wave < MAX_WAVE;
export const emptySummary = (): Summary => ({
  elapsed: 0, kills: 0, damage: 0, dodges: 0, cycles: 0, bestCycle: null, cycleStart: 0, discoveries: [],
});
export function newRun(seed: number, classId: ClassId): Save {
  return { seed: seed >>> 0, classId, version: 1, wave: 1, phase: 'ready', hp: CLASSES_DATA[classId].hp, build: {}, summary: emptySummary(), options: [] };
}
export function applyReward(save: Save, id: string): Save {
  if (save.phase !== 'reward' || !save.options.includes(id)) return save;
  return { ...save, ...chooseUpgrade(save.build, save.hp, id, save.classId), phase: 'ready', options: [] };
}
export function continueInfinite(save: Save): Save {
  if (save.phase !== 'victory' || save.wave !== 20) return save;
  const stats = getStats(save.classId, save.build);
  return { ...save, phase: 'ready', wave: 21, hp: Math.min(stats.hp, save.hp + stats.hp * BALANCE.waveHeal),
    summary: { ...save.summary, cycleStart: save.summary.elapsed }, options: [] };
}

export class Simulation {
  readonly start: Save;
  readonly classId: ClassId;
  readonly plan: WavePlan;
  readonly stats;
  readonly build: Build;
  readonly summary: Summary;
  readonly random: () => number;
  readonly player: Player;
  enemies: Enemy[] = [];
  friendly: Missile[] = [];
  hostile: Missile[] = [];
  hazards: Hazard[] = [];
  tells: Tell[] = [];
  hearts: Heart[] = [];
  events: Effect[] = [];
  vortex: Vortex | null = null;
  aimPoint: Vec | Enemy | null = null;
  serial = 0;
  queueIndex = 0;
  time = 0;
  status: 'active' | 'cleared' | 'defeated' = 'active';
  conditionAt = 5.8;
  nextSpawnAt = 0;

  constructor(save: Save) {
    this.start = save;
    this.classId = save.classId;
    this.plan = makeWave(save.seed, save.wave);
    this.build = { ...save.build };
    this.stats = getStats(this.classId, this.build);
    this.summary = structuredClone(save.summary);
    this.random = rng(waveSeed(save.seed, save.wave, 832));
    this.player = {
      x: ARENA.width * .5, y: ARENA.height * .52, hp: clamp(save.hp, 1, this.stats.hp), radius: 16, angle: -Math.PI / 2,
      attack: 0, skill: 0, dodge: 0, dash: 0, dashAngle: 0, invuln: .25,
      attackBuffer: 0, skillBuffer: 0, dashBuffer: 0, recoil: 0, hit: 0, moving: 0,
      shield: this.build.selo ? this.stats.hp * .27 : 0, shieldTime: 0,
      afterDash: 0, blinkHit: null, blinkDamage: 0,
    };
  }
  get remaining(): number {
    return this.plan.queue.length - this.queueIndex + this.tells.length + this.enemies.length;
  }
  get boonDamage(): number { return this.build.chama && this.time < 14 ? 1.24 : 1; }
  get boss(): Enemy | undefined { return this.enemies.find(e => ENEMIES[e.id].behavior === 'boss'); }
  discover(id: string): void {
    if (!this.summary.discoveries.includes(id)) this.summary.discoveries.push(id);
  }
  emit(effect: Effect): void {
    if (this.events.length < BALANCE.cap.events) this.events.push(effect);
  }
  drainEvents(): Effect[] { return this.events.splice(0); }
  nearestEnemy(): Enemy | null {
    let best: Enemy | null = null;
    let score = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.born > 0) continue;
      const blocked = this.classId !== 'guerreiro' && ARENA.pillars.some(p => segmentDistance(p.x, p.y, this.player, e) < p.r + 4);
      const d = distance(e, this.player) + (blocked ? 160 : 0);
      if (d < score) { best = e; score = d; }
    }
    return best;
  }
  cancelHazards(id: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) if (this.hazards[i].owner === id) this.hazards.splice(i, 1);
  }

  private spawnPosition(id: Enemy['id']): Vec | null {
    const b = ARENA.bounds;
    const margin = ENEMIES[id].radius + 32;
    const p = this.player;
    const min = ENEMIES[id].behavior === 'boss' ? 295 : BALANCE.spawnMin;
    for (let i = 0; i < 38; i++) {
      const angle = this.random() * TAU;
      const r = min + 32 + this.random() * 178;
      const x = clamp(p.x + Math.cos(angle) * r, b.x + margin, b.right - margin);
      const y = clamp(p.y + Math.sin(angle) * r, b.y + margin, b.bottom - margin);
      const point = { x, y };
      if (distance(p, point) < min || ARENA.pillars.some(col => distance(col, point) < col.r + margin)) continue;
      if (this.tells.some(other => distance(other, point) < 151) || this.enemies.some(other => distance(other, point) < other.radius + margin)) continue;
      return point;
    }
    return null;
  }

  private spawn(dt: number): void {
    for (let i = this.tells.length - 1; i >= 0; i--) {
      const tell = this.tells[i];
      tell.time -= dt;
      if (tell.time > 0) continue;
      if (distance(tell, this.player) < BALANCE.spawnMin) {
        const point = this.spawnPosition(tell.id);
        if (point) { Object.assign(tell, point, { time: tell.total }); continue; }
        tell.time = .21;
        continue;
      }
      this.enemies.push(materialize(this, tell));
      this.tells.splice(i, 1);
    }
    const next = this.plan.queue[this.queueIndex];
    if (!next || next.at > this.time || this.time < this.nextSpawnAt || this.tells.length >= 3 || this.tells.length + this.enemies.length >= this.plan.liveCap) return;
    const point = this.spawnPosition(next.id);
    if (!point) { this.nextSpawnAt = this.time + .2; return; }
    const notice = ENEMIES[next.id].behavior === 'boss' ? 1.14 : .76;
    this.tells.push({ ...point, id: next.id, elite: !!next.elite, time: notice, total: notice });
    this.queueIndex++;
    this.nextSpawnAt = this.time + (this.plan.index <= 5 ? .48 : .31);
  }

  private reap(dt: number): void {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp > 0) continue;
      this.cancelHazards(e.serial);
      this.enemies.splice(i, 1);
      this.summary.kills = boundedAdd(this.summary.kills, 1);
      p.hp = Math.min(this.stats.hp, p.hp + this.stats.drain);
      const drop = e.elite || ENEMIES[e.id].behavior === 'boss' || (this.summary.kills % 5 === 0 && (p.hp < this.stats.hp * .9 || this.random() < .35));
      if (drop && this.hearts.length < BALANCE.cap.hearts) this.hearts.push({ x: e.x, y: e.y, life: 13, amount: this.stats.hp * BALANCE.heartHeal * this.stats.heal });
      this.emit({ type: 'death', x: e.x, y: e.y, size: e.radius, color: ENEMIES[e.id].color, id: e.id });
    }
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.life -= dt;
      if (h.life <= 0) this.hearts.splice(i, 1);
      else if (distance(h, p) < 32 && p.hp > 0 && p.hp < this.stats.hp) {
        p.hp = Math.min(this.stats.hp, p.hp + h.amount);
        this.emit({ type: 'heal', x: p.x, y: p.y, size: 44, color: '#81e6b7', value: Math.round(h.amount) });
        this.hearts.splice(i, 1);
      }
    }
  }

  step(input: Input): void {
    if (this.status !== 'active') return;
    const dt = STEP;
    this.time += dt;
    this.summary.elapsed = boundedAdd(this.summary.elapsed, dt);
    stepPlayer(this, input, dt);
    this.spawn(dt);
    if (this.plan.condition && this.time >= this.conditionAt && this.hazards.length <= 2 && this.remaining > 0) {
      conditionStep(this, this.plan.condition);
      this.conditionAt = this.time + 7.65 + this.random() * 1.35;
    }
    stepCombat(this, dt);
    stepEnemies(this, dt);
    this.reap(dt);
    if (this.player.hp <= 0) this.status = 'defeated';
    else if (!this.remaining) this.status = 'cleared';
  }

  checkpoint(): Save {
    const data = { ...this.start, build: { ...this.build }, summary: structuredClone(this.summary), hp: this.player.hp };
    if (this.status !== 'cleared') return data;
    delete data.build.selo; delete data.build.chama;
    if (this.plan.index > 20 && cycleSlot(this.plan.index) === 4) {
      data.summary.cycles = boundedAdd(data.summary.cycles, 1);
      const seconds = data.summary.elapsed - data.summary.cycleStart;
      if (!data.summary.bestCycle || seconds < data.summary.bestCycle.seconds) {
        data.summary.bestCycle = { index: cycleOf(this.plan.index), seconds, health: this.player.hp / this.stats.hp };
      }
      data.summary.cycleStart = data.summary.elapsed;
    }
    if (!isRewardWave(this.plan.index)) return { ...data, phase: 'victory', options: [] };
    const hp = clamp(this.player.hp + this.stats.hp * BALANCE.waveHeal * this.stats.heal, this.stats.hp * BALANCE.checkpointHeal, this.stats.hp);
    return {
      ...data, hp, wave: nextWave(this.plan.index), phase: 'reward',
      options: offerRewards(this.start.seed, this.plan.index, this.classId, data.build, hp),
    };
  }
}
