import { allowedCustomRank, createCustomRun, customBudget } from '../src/custom';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { ARENA, BALANCE, CLASSES_DATA, CONDITIONS, ENEMIES } from '../src/data';
import { pointInHazard, segmentDistance } from '../src/combat';
import { cycleOf, distance, MAX_WAVE, norm, polar } from '../src/math';
import { applyReward, continueInfinite, newRun, Simulation } from '../src/sim';
import { parseCheckpoint } from '../src/storage';
import { CLASSES, type ClassId, type Input, type Save, type Vec } from '../src/types';
import { makeWave, threatCost } from '../src/waves';
import { UPGRADES, getStats } from '../src/rewards';

const seed = 2179281326;
const directions = [{ x: 0, y: 0 }, ...Array.from({ length: 16 }, (_, i) => polar(i * Math.PI / 8))];
function los(a: Vec, b: Vec): boolean {
  return !ARENA.pillars.some(p => segmentDistance(p.x, p.y, a, b) < p.r + 7);
}

function pilot(sim: Simulation): Input {
  const p = sim.player, c = CLASSES_DATA[sim.classId];
  const targets = sim.enemies.filter(e => e.hp > 0 && e.born <= 0 && e.phaseTime <= 0);
  const target = targets.sort((a, b) => {
    const rank = (e: typeof a) => distance(e, p) + (los(p, e) ? 0 : 135) - (e.id === 'acólito' ? 85 : 0);
    return rank(a) - rank(b);
  })[0];
  const desired = { guerreiro: 88, arqueira: 274, mago: 228, ladina: 155 }[sim.classId];
  const safeHeart = p.hp < sim.stats.hp * .81 ? sim.hearts.find(h => distance(p, h) < 175) : undefined;
  const b = ARENA.bounds;
  let choice = directions[0], min = Infinity;
  const dodge = sim.hazards.some(h => h.action !== 'heal' && h.delay <= .25 && pointInHazard(p, h)) ||
    sim.hostile.some(m => segmentDistance(p.x, p.y, m, { x: m.x + m.vx * .21, y: m.y + m.vy * .21 }) < p.radius + m.radius + 10);
  const alternatives = target ? [...directions, norm(target.x - p.x, target.y - p.y)] : [...directions, norm(600 - p.x, 390 - p.y)];
  for (const move of alternatives) {
    const length = dodge && p.dodge <= 0 ? 141 : 83;
    const point = { x: p.x + move.x * length, y: p.y + move.y * length, radius: p.radius };
    let score = target ? Math.abs(distance(point, target) - desired) : distance(point, { x: 600, y: 390 }) * .35;
    if (target && sim.classId !== 'guerreiro' && !los(point, target)) score += 125;
    if (safeHeart) score += distance(point, safeHeart) * 1.15;
    if (point.x < b.x + 22 || point.x > b.right - 22 || point.y < b.y + 22 || point.y > b.bottom - 22) score += 180;
    if (ARENA.pillars.some(col => segmentDistance(col.x, col.y, p, point) < col.r + 18)) score += 95;
    for (const e of sim.enemies) score += Math.max(0, e.radius + 41 - distance(point, e)) * 4;
    for (const h of sim.hazards) if (h.action !== 'heal' && pointInHazard(point, h)) score += 185 / (.35 + h.delay);
    for (const m of sim.hostile) {
      if (segmentDistance(point.x, point.y, m, { x: m.x + m.vx * .5, y: m.y + m.vy * .5 }) < p.radius + m.radius + 12) score += 140;
    }
    if (score < min) { min = score; choice = move; }
  }
  const skill = p.skill <= 0 && !!target && los(p, target) &&
    distance(p, target) <= c.skill.range * (sim.classId === 'guerreiro' ? .94 : .96);
  return { move: choice, aim: target ? { x: target.x, y: target.y } : null, attack: true, skill, dodge: dodge && (choice.x !== 0 || choice.y !== 0) };
}
function play(save: Save, pressureSeconds = 0): { sim: Simulation; peaks: number[]; phases: Set<number> } {
  const sim = new Simulation(save), phases = new Set<number>();
  const peaks = [0, 0, 0, 0, 0];
  let input = pilot(sim);
  for (let tick = 0; tick < 60 * 240 && sim.status === 'active'; tick++) {
    if (tick % 4 === 0) input = pilot(sim);
    sim.step(tick < pressureSeconds * 60 ? { ...input, attack: false, skill: false } : input);
    if (sim.boss) phases.add(sim.boss.phase);
    const values = [sim.enemies.length, sim.hostile.length, sim.friendly.length, sim.hazards.length, sim.tells.length];
    for (let i = 0; i < values.length; i++) peaks[i] = Math.max(peaks[i], values[i]);
    assert.ok(sim.queueIndex <= sim.plan.queue.length);
    assert.ok(sim.enemies.length + sim.tells.length <= sim.plan.liveCap);
    assert.ok(sim.hostile.length <= BALANCE.cap.hostile && sim.friendly.length <= BALANCE.cap.friendly && sim.hazards.length <= BALANCE.cap.zones);
    assert.ok([sim.player.x, sim.player.y, sim.player.hp, ...sim.enemies.flatMap(e => [e.hp, e.x, e.y, e.cooldown])].every(Number.isFinite), 'Valores finitos');
    sim.drainEvents();
  }
  assert.equal(sim.status, 'cleared', `${save.classId} · onda ${save.wave} · ${sim.time.toFixed(2)}s · ${sim.summary.kills} baixas · ${sim.remaining} restantes`);
  assert.equal(sim.remaining, 0);
  return { sim, peaks, phases };
}

const fixtures: Record<string, Save> = {};
const stories = [];
for (const id of CLASSES) {
  let save = newRun(seed, id);
  const phases = new Set<number>();
  const route = [];
  while (save.wave <= 25) {
    if (id === 'arqueira' && [1, 5, 8, 12, 17, 19, 20, 21, 22, 23, 24, 25].includes(save.wave)) fixtures[save.wave] = save;
    const { sim, phases: current } = play(save);
    current.forEach(phase => phases.add(phase));
    if ([1, 5, 12, 19, 20, 21, 25].includes(save.wave)) route.push([save.wave, Number(sim.time.toFixed(1)), Math.round(sim.player.hp)]);
    const after = sim.checkpoint();
    assert.deepEqual(parseCheckpoint(JSON.stringify(after)), after);
    if (after.phase === 'victory') {
      assert.deepEqual([...phases], [1, 2]);
      if (id === 'arqueira') fixtures.vitoria = after;
      save = continueInfinite(after);
      assert.equal(save.wave, 21);
      assert.deepEqual(save.build, after.build);
      assert.equal(save.classId, after.classId);
    } else {
      const id = rewardFor(after);
      save = applyReward(after, id);
    }
  }
  assert.equal(save.summary.cycles, 1);
  stories.push({ classId: id, ...save.summary, route });
}
function rewardFor(save: Save): string {
  const priority = save.classId === 'guerreiro' ? ['fio', 'ritmo', 'armadura', 'impacto', 'ceifa', 'vigor', 'sangue']
    : ['fio', 'ritmo', 'passante', 'ignicao', 'leque', 'vigor', 'sangue', 'armadura', 'distancia', 'supernova'];
  return priority.find(id => save.options.includes(id)) ?? save.options[0];
}

const extremes = [];
for (const wave of [100, 500, 1000, 1001, 1002, 1003, 1004, MAX_WAVE]) {
  const base = newRun(seed, 'mago');
  const build = Object.fromEntries(UPGRADES.filter(u => !['balsamo', 'selo', 'chama'].includes(u.id) && (!u.for || u.for === base.classId)).map(u => [u.id, u.cap]));
  const save = { ...base, wave, build, hp: getStats(base.classId, build).hp };
  const plan = makeWave(seed, wave);
  assert.deepEqual(plan, makeWave(seed, wave));
  assert.ok(plan.queue.reduce((sum, e) => sum + threatCost(e), 0) + (plan.condition ? CONDITIONS[plan.condition].cost : 0) <= plan.budget);
  assert.ok(plan.queue.every((e, i) => Number.isFinite(e.at) && (i === 0 || e.at > plan.queue[i - 1].at)));
  assert.ok(plan.queue.filter(e => ENEMIES[e.id].behavior === 'support').length <= 2);
  assert.ok(plan.queue.every(e => !plan.condition || !CONDITIONS[plan.condition].incompatible.includes(e.id)));
  const { sim, peaks } = play(save, 8);
  const after = sim.checkpoint();
  assert.deepEqual(parseCheckpoint(JSON.stringify(after)), after);
  if (wave === MAX_WAVE) assert.equal(after.phase, 'victory');
  assert.ok(JSON.stringify(after).length < 1200);
  if (wave === 1003) fixtures[wave] = save;
  extremes.push({ wave, cycle: cycleOf(wave), budget: plan.budget, queue: plan.queue.length, peaks, time: Number(sim.time.toFixed(1)), hp: Math.round(sim.player.hp), bytes: Buffer.byteLength(JSON.stringify(after)) });
}

const first = new Simulation(newRun(seed, 'arqueira'));
const repeated = new Simulation(newRun(seed, 'arqueira'));
for (let i = 0; i < 2500; i++) {
  const input = pilot(first);
  first.step(input); repeated.step(input);
}
assert.deepEqual(first.checkpoint(), repeated.checkpoint());
assert.deepEqual(first.player, repeated.player);
assert.deepEqual(first.enemies, repeated.enemies);
assert.equal(parseCheckpoint('{"build":'), null);
assert.equal(parseCheckpoint(JSON.stringify({ ...newRun(seed, 'mago'), wave: MAX_WAVE + 1 })), null);
assert.equal(parseCheckpoint(JSON.stringify({ ...newRun(seed, 'mago'), build: { fio: -1 } })), null);

assert.deepEqual([1, 2, 20, 21, 22, 100].map(customBudget), [0, 1, 19, 19, 20, 98]);
assert.equal(customBudget(MAX_WAVE), MAX_WAVE - 2);
assert.equal(createCustomRun({ wave: 2, classId: 'mago', build: { fio: 2 } }, seed), null);
assert.equal(createCustomRun({ wave: 100, classId: 'mago', build: { leque: 1 } }, seed), null);
assert.equal(createCustomRun({ wave: 100, classId: 'mago', build: { fio: 10 } }, seed), null);
assert.equal(createCustomRun({ wave: 21, classId: 'mago', build: { selo: 1 } }, seed), null);
assert.equal(createCustomRun({ wave: MAX_WAVE + 1, classId: 'mago', build: {} }, seed), null);
const cappedMage = Object.fromEntries(UPGRADES.filter(up => (!up.for || up.for === 'mago') && !['selo', 'chama', 'balsamo'].includes(up.id)).map(up => [up.id, up.cap]));
assert.equal(allowedCustomRank({ wave: 100, classId: 'mago', build: cappedMage }, 'selo'), 1);
assert.equal(allowedCustomRank({ wave: 100, classId: 'mago', build: cappedMage }, 'chama'), 1);
assert.equal(allowedCustomRank({ wave: 100, classId: 'mago', build: { ...cappedMage, fio: 8 } }, 'chama'), 0);
const training = createCustomRun({ wave: 100, classId: 'mago', build: { ...cappedMage, selo: 1 } }, seed);
assert.ok(training);
assert.equal(training.wave, 100);
assert.ok(new Simulation(training).player.shield > 0);

if (process.env.VIGILIA_FIXTURES) writeFileSync(process.env.VIGILIA_FIXTURES, JSON.stringify(fixtures));
console.log(JSON.stringify({ seed, stories: stories.map(({ classId, kills, elapsed, cycles, bestCycle, route }) => ({ classId, kills, elapsed: Math.round(elapsed), cycles, bestCycle, route })), extremes }, null, 2));
