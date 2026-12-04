import { ARENA, BALANCE, BOSSES, ENEMIES, ENEMY_ATTACKS } from './data';
import { hurtPlayer, moveInArena, pointInHazard, projectile } from './combat';
import { clamp, distance, norm, polar, TAU } from './math';
import type { Enemy, Hazard, Tell } from './model';
import type { Simulation } from './sim';
import type { Condition, Vec } from './types';

export function materialize(sim: Simulation, tell: Tell): Enemy {
  const spec = ENEMIES[tell.id];
  const elite = tell.elite ? spec.behavior === 'boss' ? 1.28 : 1.72 : 1;
  const maxHp = Math.round(spec.hp * sim.plan.hp * elite);
  return {
    x: tell.x, y: tell.y, id: tell.id, elite: tell.elite, serial: ++sim.serial, hp: maxHp, maxHp,
    radius: spec.radius * (tell.elite ? 1.12 : 1), angle: 0, born: .29,
    cooldown: .62 + sim.random() * .73, stun: 0, hurt: 0, moving: 0,
    dash: 0, dashAngle: 0, dashHit: false, burn: 0, dot: 0, phase: 1, pattern: 0,
    phaseTime: 0, label: 'Emergindo', labelTime: .9,
  };
}
type AttackSpec = Pick<Hazard, 'shape' | 'action' | 'radius' | 'width' | 'angle' | 'damage' | 'label'>;
function tell(sim: Simulation, owner: Enemy | null, pos: Vec, options: AttackSpec, seconds: number, color: string): boolean {
  if (sim.hazards.length >= BALANCE.cap.zones) return false;
  sim.hazards.push({
    ...options, x: pos.x, y: pos.y, owner: owner?.serial ?? 0,
    color, delay: seconds, total: seconds,
  });
  if (owner) { owner.label = options.label; owner.labelTime = seconds + .58; }
  return true;
}

export function conditionStep(sim: Simulation, kind: Condition): void {
  const p = sim.player;
  const angle = sim.random() * TAU;
  const notice = 1.08;
  const damage = 15 * sim.plan.damage;
  const pos = { x: p.x, y: p.y };
  const common = { action: 'arena', angle, damage, width: 0 } as const;
  if (kind === 'fendas') {
    tell(sim, null, pos, { ...common, shape: 'circle', radius: 91, label: 'Fenda' }, notice, '#ff8189');
  } else if (kind === 'eclipse') {
    const v = polar(angle, 320);
    tell(sim, null, { x: pos.x - v.x, y: pos.y - v.y }, { ...common, shape: 'line', radius: 640, width: 40, label: 'Eclipse' }, notice, '#f387ac');
  } else if (kind === 'brasas') {
    const v = polar(angle, 104);
    tell(sim, null, { x: pos.x - v.x, y: pos.y - v.y }, { ...common, shape: 'circle', radius: 76, label: 'Brasas' }, notice, '#ffab73');
    tell(sim, null, { x: pos.x + v.x, y: pos.y + v.y }, { ...common, shape: 'circle', radius: 76, label: 'Brasas' }, notice + .2, '#ffab73');
  } else {
    const v = polar(angle, 100);
    tell(sim, null, { x: p.x + v.x, y: p.y + v.y }, { ...common, shape: 'ring', radius: 155, width: 62, label: 'Ressonância' }, notice + .1, '#fda48f');
  }
}

function bossAttack(sim: Simulation, e: Enemy, angle: number, damage: number): void {
  const p = sim.player;
  const def = BOSSES[e.id as keyof typeof BOSSES];
  const attacks = e.phase === 1 ? def.attacks : def.second;
  const patterns = attacks[e.pattern++ % attacks.length];
  const color = e.phase === 2 ? '#ff809d' : '#ffb58a';
  for (const pattern of patterns) {
    const v = polar(angle + 1.5, 159);
    const b = ARENA.bounds;
    const flank = { x: clamp(p.x + v.x, b.x + 45, b.right - 45), y: clamp(p.y + v.y, b.y + 45, b.bottom - 45) };
    const target = pattern.place === 'self' ? e : pattern.place === 'target' ? p : flank;
    const width = pattern.action === 'charge' ? e.radius + 5 : pattern.width;
    tell(sim, e, target, { ...pattern, angle, width, damage }, pattern.delay, color);
  }
  e.cooldown = (e.phase === 2 ? def.secondCooldown : def.cooldown) * sim.plan.cadence + sim.random() * .24;
}

function enemyAttack(sim: Simulation, e: Enemy, angle: number): void {
  const spec = ENEMIES[e.id];
  const damage = spec.damage * sim.plan.damage * (e.elite ? 1.17 : 1);
  if (spec.behavior === 'boss') { bossAttack(sim, e, angle, damage); return; }
  const pattern = ENEMY_ATTACKS[spec.behavior];
  const width = spec.behavior === 'ranged' && e.elite ? .42 : pattern.width;
  tell(sim, e, e, { ...pattern, angle, width, damage }, pattern.delay, pattern.color);
  const jitter = spec.behavior === 'ranged' || spec.behavior === 'rush' ? sim.random() * .55 : 0;
  e.cooldown = (pattern.cooldown + jitter) * sim.plan.cadence;
}

function routeToward(e: Enemy, vector: Vec, amount: number): void {
  const before = { x: e.x, y: e.y };
  moveInArena(e, vector.x * amount, vector.y * amount);
  if (distance(e, before) > amount * .29) return;
  const pillar = ARENA.pillars.find(p => distance(p, e) < p.r + e.radius + 5);
  if (!pillar) return;
  const side = e.serial % 2 ? 1 : -1;
  const radial = norm(e.x - pillar.x, e.y - pillar.y);
  moveInArena(e, -radial.y * amount * side, radial.x * amount * side);
}

function stepEnemy(sim: Simulation, e: Enemy, dt: number): void {
  if (e.hp <= 0) return;
  const p = sim.player, spec = ENEMIES[e.id];
  e.hurt -= dt; e.born -= dt; e.cooldown -= dt; e.stun -= dt; e.labelTime -= dt;
  e.moving = 0;
  if (e.born > 0) return;
  if (e.burn > 0) {
    e.burn -= dt;
    if (e.phaseTime <= 0) {
      const damage = Math.min(e.hp, e.dot * dt);
      e.hp -= damage;
      sim.summary.damage = Math.min(Number.MAX_SAFE_INTEGER, sim.summary.damage + damage);
    }
  }
  if (e.phaseTime > 0) {
    e.phaseTime -= dt;
    return;
  }
  if (e.id === 'arauto' && e.phase === 1 && e.hp > 0 && e.hp / e.maxHp <= BOSSES.arauto.phaseAt) {
    e.phase = 2;
    e.pattern = 0;
    e.phaseTime = 1.5;
    e.cooldown = 1.75;
    e.dash = 0;
    e.label = 'O Véu se rompe';
    e.labelTime = 2;
    sim.cancelHazards(e.serial);
    sim.hostile.length = 0;
    sim.emit({ type: 'phase', x: e.x, y: e.y, size: 235, color: '#e58afb', text: 'O Véu se rompe' });
    return;
  }
  if (e.dash > 0) {
    e.dash -= dt;
    const v = polar(e.dashAngle, (spec.behavior === 'boss' ? 565 : 482) * dt);
    const before = { x: e.x, y: e.y };
    moveInArena(e, v.x, v.y);
    e.moving = 1;
    if (distance(e, before) < .7) e.dash = 0;
    if (!e.dashHit && distance(e, p) < e.radius + p.radius + 12) {
      e.dashHit = true;
      hurtPlayer(sim, spec.damage * sim.plan.damage * (e.elite ? 1.17 : 1));
    }
    return;
  }
  const marked = sim.hazards.some(hazard => hazard.owner === e.serial);
  if (e.stun > 0 || marked) return;
  const d = distance(p, e), a = Math.atan2(p.y - e.y, p.x - e.x);
  e.angle = a;
  const range = spec.behavior === 'chase' ? 48 + e.radius
    : spec.behavior === 'rush' ? 340 : spec.behavior === 'ranged' ? 460 : spec.behavior === 'support' ? 560 : 690;
  const demanding = sim.hazards.filter(h => h.action !== 'heal');
  const allow = demanding.length < (sim.plan.boss ? 4 : 5) && (!['rush', 'boss'].includes(spec.behavior) || demanding.filter(h => h.shape === 'line').length < 2);
  if (d < range && e.cooldown <= 0 && allow) {
    if (spec.behavior !== 'support' || sim.enemies.some(ally => ally !== e && ally.hp < ally.maxHp && distance(ally, e) < 184)) {
      enemyAttack(sim, e, a);
      return;
    }
    e.cooldown = .5;
  }
  let walk = 1;
  if (spec.behavior === 'ranged' || spec.behavior === 'support') walk = d < 213 ? -.78 : d > 309 ? 1 : .39;
  if (spec.behavior === 'boss' && d < 137) walk = .2;
  if (spec.behavior === 'chase' && d < 36) walk = .12;
  const lateral = (spec.behavior === 'ranged' || spec.behavior === 'support') && d >= 213 && d <= 309;
  const direction = polar(a + (lateral ? Math.PI * .47 * (e.serial % 2 ? 1 : -1) : 0));
  const speed = spec.speed * sim.plan.speed * (e.elite ? 1.075 : 1) * (e.phase === 2 ? 1.16 : 1);
  routeToward(e, direction, speed * walk * dt);
  e.moving = Math.abs(walk);
}

function resolveHazard(sim: Simulation, h: Hazard, owner: Enemy | undefined): void {
  if (h.action === 'charge' && owner) {
    owner.dash = ENEMIES[owner.id].behavior === 'boss' ? .78 : .68;
    owner.dashHit = false; owner.dashAngle = h.angle;
    return;
  }
  if (h.action === 'heal') {
    for (const e of sim.enemies) {
      if (e.hp <= 0 || e === owner || distance(e, h) > h.radius || e.id === 'arauto') continue;
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .18);
    }
    sim.emit({ type: 'heal', x: h.x, y: h.y, size: h.radius, color: h.color });
    return;
  }
  if (h.action === 'bolts' || h.action === 'crown') {
    const n = h.action === 'crown' ? 11 : owner && ENEMIES[owner.id].behavior === 'boss' ? 5 : owner?.elite ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const angle = h.action === 'crown' ? h.angle + TAU * i / n : h.angle + (n === 1 ? 0 : h.width * (2 * i / (n - 1) - 1) * .81);
      const v = polar(angle, (owner?.radius ?? 20) + 9);
      const speed = n >= 5 ? 236 : 318;
      projectile(sim, { x: h.x + v.x, y: h.y + v.y }, angle, speed, 716, h.damage * (n >= 5 ? .81 : 1), n >= 5 ? 10 : 8, n >= 5 ? 'ember' : 'bolt', '#ff9bc2', 1, true);
    }
    return;
  }
  if (pointInHazard(sim.player, h)) hurtPlayer(sim, h.damage);
  sim.emit({ type: 'burst', x: h.x, y: h.y, size: h.shape === 'circle' || h.shape === 'ring' ? h.radius : 50, color: h.color });
}

export function stepEnemies(sim: Simulation, dt: number): void {
  for (const e of sim.enemies) stepEnemy(sim, e, dt);
  for (let i = sim.hazards.length - 1; i >= 0; i--) {
    const h = sim.hazards[i];
    const owner = h.owner ? sim.enemies.find(e => e.serial === h.owner && e.hp > 0) : undefined;
    if (h.owner && (!owner || owner.phaseTime > 0)) { sim.hazards.splice(i, 1); continue; }
    h.delay -= dt;
    if (h.delay <= 0) {
      resolveHazard(sim, h, owner);
      sim.hazards.splice(i, 1);
    }
  }
  const pack = sim.enemies;
  for (let i = 0; i < pack.length; i++) {
    const a = pack[i];
    if (a.hp <= 0 || a.dash > 0 || a.born > 0) continue;
    for (let j = i + 1; j < pack.length; j++) {
      const b = pack[j];
      if (b.hp <= 0 || b.dash > 0 || b.born > 0) continue;
      const overlap = a.radius + b.radius - distance(a, b);
      if (overlap <= 0) continue;
      const v = norm(a.x - b.x || .001, a.y - b.y);
      const aScale = ENEMIES[a.id].behavior === 'boss' ? .1 : .48;
      const bScale = ENEMIES[b.id].behavior === 'boss' ? .1 : .48;
      moveInArena(a, v.x * overlap * aScale, v.y * overlap * aScale);
      moveInArena(b, -v.x * overlap * bScale, -v.y * overlap * bScale);
    }
    const p = sim.player;
    const overlap = a.radius + p.radius - distance(a, p);
    if (overlap > 0 && p.dash <= 0) {
      const v = norm(p.x - a.x || .001, p.y - a.y);
      moveInArena(p, v.x * overlap * .58, v.y * overlap * .58);
      if (ENEMIES[a.id].behavior !== 'boss') moveInArena(a, -v.x * overlap * .32, -v.y * overlap * .32);
    }
  }
}
