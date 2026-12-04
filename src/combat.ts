import { ARENA, BALANCE, CLASSES_DATA, ENEMIES } from './data';
import { angleDiff, boundedAdd, clamp, distance, norm, polar } from './math';
import type { Enemy, Hazard, Missile } from './model';
import { level } from './rewards';
import type { Simulation } from './sim';
import type { Input, Vec } from './types';

export function moveInArena(body: Vec & { radius: number }, dx: number, dy: number): void {
  const b = ARENA.bounds;
  body.x = clamp(body.x + dx, b.x + body.radius, b.right - body.radius);
  body.y = clamp(body.y + dy, b.y + body.radius, b.bottom - body.radius);
  for (const p of ARENA.pillars) {
    const r = p.r + body.radius;
    const x = body.x - p.x, y = body.y - p.y;
    const d2 = x * x + y * y;
    if (d2 >= r * r) continue;
    const direction = d2 > .001 ? norm(x, y) : { x: 1, y: 0 };
    body.x = clamp(p.x + direction.x * r, b.x + body.radius, b.right - body.radius);
    body.y = clamp(p.y + direction.y * r, b.y + body.radius, b.bottom - body.radius);
  }
}

export function segmentDistance(x: number, y: number, a: Vec, b: Vec): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l > 0 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / l, 0, 1) : 0;
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
}

export function pointInHazard(body: Vec & { radius: number }, zone: Hazard): boolean {
  const d = distance(body, zone);
  switch (zone.shape) {
    case 'line': {
      const v = polar(zone.angle, zone.radius);
      return segmentDistance(body.x, body.y, zone, { x: zone.x + v.x, y: zone.y + v.y }) <= zone.width + body.radius * .65;
    }
    case 'fan': return d <= zone.radius + body.radius && Math.abs(angleDiff(Math.atan2(body.y - zone.y, body.x - zone.x), zone.angle)) <= zone.width;
    case 'ring': return d >= zone.width - body.radius * .45 && d <= zone.radius + body.radius * .45;
    default: return d <= zone.radius + body.radius * .55;
  }
}

export function projectile(sim: Simulation, origin: Vec, angle: number, speed: number, range: number,
  damage: number, radius: number, kind: Missile['kind'], color: string, pierce = 1, hostile = false): void {
  const list = hostile ? sim.hostile : sim.friendly;
  if (list.length >= (hostile ? BALANCE.cap.hostile : BALANCE.cap.friendly)) return;
  const v = polar(angle, speed);
  list.push({
    x: origin.x, y: origin.y, vx: v.x, vy: v.y, life: range / speed, range, traveled: 0,
    damage, radius, kind, color, pierce, hits: [],
  });
}

export function hurtPlayer(sim: Simulation, raw: number): void {
  const p = sim.player;
  if (p.invuln > 0 || p.hp <= 0) return;
  let damage = raw * (1 - sim.stats.armor);
  if (p.shield > 0) {
    const blocked = Math.min(p.shield, damage);
    p.shield -= blocked;
    damage -= blocked;
  }
  p.hp = Math.max(0, p.hp - damage);
  p.invuln = .63;
  p.hit = .23;
  sim.emit({ type: 'hurt', x: p.x, y: p.y, color: '#fa818a', size: 40, value: Math.ceil(damage) });
}

export function hurtEnemy(sim: Simulation, enemy: Enemy, raw: number, force = 0, angle?: number, surprise = false): void {
  if (enemy.hp <= 0 || enemy.born > 0 || enemy.phaseTime > 0) return;
  const finish = level(sim.build, 'carrasco');
  const low = enemy.hp < enemy.maxHp * .3;
  const damage = raw * (low ? 1 + finish * .19 : 1);
  if (surprise && low && finish) sim.discover('duelo');
  const actual = Math.min(damage, enemy.hp);
  enemy.hp -= actual;
  enemy.hurt = .15;
  sim.summary.damage = boundedAdd(sim.summary.damage, actual);
  if (force && ENEMIES[enemy.id].behavior !== 'boss') {
    const v = polar(angle ?? Math.atan2(enemy.y - sim.player.y, enemy.x - sim.player.x), force / (enemy.elite ? 1.7 : 1));
    moveInArena(enemy, v.x, v.y);
    enemy.stun = Math.max(enemy.stun, force > 35 ? .4 : .1);
  }
  sim.emit({ type: 'impact', x: enemy.x, y: enemy.y, color: CLASSES_DATA[sim.classId].color, size: force > 25 ? 22 : 13, value: Math.round(damage) });
}

function attack(sim: Simulation, aim: number): void {
  const c = CLASSES_DATA[sim.classId], p = sim.player, b = sim.build;
  const surprise = p.afterDash > 0 && level(b, 'trama') > 0;
  const bonus = surprise ? 1.31 + .16 * level(b, 'trama') : 1;
  const damage = c.attack.damage * sim.stats.damage * sim.boonDamage * bonus;
  p.afterDash = surprise ? 0 : p.afterDash;
  p.recoil = .22;
  p.attack = sim.stats.attackCd;
  const a = polar(aim, p.radius + 4);
  const origin = { x: p.x + a.x, y: p.y + a.y };
  if (sim.classId === 'guerreiro') {
    const reach = c.attack.range * sim.stats.range;
    const spread = 1.07 + .13 * level(b, 'ceifa');
    let hits = 0;
    for (const e of sim.enemies) {
      const delta = angleDiff(Math.atan2(e.y - p.y, e.x - p.x), aim);
      if (e.hp <= 0 || e.born > 0 || distance(e, p) > reach + e.radius || Math.abs(delta) > spread) continue;
      hits++;
      hurtEnemy(sim, e, damage, 30, aim, surprise);
    }
    if (hits >= 3 && level(b, 'ceifa')) p.skill = Math.max(0, p.skill - .45);
    sim.emit({ type: 'attack', ...origin, color: c.color, size: reach, angle: aim, value: spread });
    return;
  }
  if (sim.classId === 'arqueira') {
    projectile(sim, origin, aim, 1000, c.attack.range, damage, 5, 'arrow', c.color, 1 + level(b, 'passante'));
  } else if (sim.classId === 'mago') {
    const target = sim.aimPoint;
    const range = target ? clamp(distance(origin, target), 54, c.attack.range) : c.attack.range;
    projectile(sim, origin, aim, 485, range, damage, 13, 'orb', c.color);
  } else {
    const leque = level(b, 'leque');
    for (const offset of leque ? [-.49, -.24, 0, .24, .49] : [-.23, 0, .23]) {
      const range = c.attack.range * (1 + .12 * leque);
      projectile(sim, origin, aim + offset, 795, range, damage, 6, 'knife', c.color);
    }
    if (surprise && leque) sim.discover('sombra');
  }
  sim.emit({ type: 'attack', ...origin, color: c.color, size: 28, angle: aim });
}

function skill(sim: Simulation, aim: number): void {
  const c = CLASSES_DATA[sim.classId], p = sim.player, b = sim.build;
  const damage = c.skill.damage * sim.stats.damage * sim.boonDamage;
  p.skill = sim.stats.skillCd;
  const a = polar(aim, p.radius + 4);
  const origin = { x: p.x + a.x, y: p.y + a.y };
  switch (sim.classId) {
    case 'guerreiro': {
      const impact = level(b, 'impacto'), shield = level(b, 'baluarte');
      const radius = c.skill.range * (1 + impact * .13);
      for (const e of sim.enemies) {
        if (distance(e, p) > radius + e.radius) continue;
        hurtEnemy(sim, e, damage * (1 + impact * .18), 62);
        if (ENEMIES[e.id].behavior !== 'boss') e.stun = Math.max(e.stun, .7 + impact * .14);
      }
      if (shield) {
        p.shield = Math.max(p.shield, 9 + shield * 10);
        p.shieldTime = 4;
      }
      if (impact && shield) sim.discover('muralha');
      sim.emit({ type: 'burst', x: p.x, y: p.y, size: radius, color: c.color });
      break;
    }
    case 'arqueira': {
      projectile(sim, origin, aim, 1220, c.skill.range, damage, 20, 'spectral', c.color, 32);
      const extra = level(b, 'rajada');
      if (extra) {
        for (const offset of [-.21, .21]) projectile(sim, origin, aim + offset, 1080, c.skill.range * .8, damage * (.24 + .12 * extra), 10, 'spectral', c.color, 16);
      }
      break;
    }
    case 'mago': {
      const target = sim.aimPoint;
      const range = target ? clamp(distance(p, target), 38, c.skill.range) : 200;
      const v = polar(aim, range);
      const power = level(b, 'nucleo');
      const bounds = ARENA.bounds;
      sim.vortex = {
        x: clamp(p.x + v.x, bounds.x + 28, bounds.right - 28), y: clamp(p.y + v.y, bounds.y + 28, bounds.bottom - 28),
        radius: 137 * (1 + .11 * power), life: 2.65, tick: .18, damage, power,
      };
      break;
    }
    case 'ladina': {
      const shadow = level(b, 'sombra');
      p.dash = c.skill.range * (1 + .11 * shadow) / 990;
      p.dashAngle = aim;
      p.invuln = Math.max(p.invuln, p.dash + .07);
      p.blinkHit = [];
      p.blinkDamage = damage;
      break;
    }
  }
  sim.emit({ type: 'skill', x: p.x, y: p.y, color: c.color, size: 50, angle: aim });
}

export function stepPlayer(sim: Simulation, input: Input, dt: number): void {
  const p = sim.player, c = CLASSES_DATA[sim.classId];
  p.attack -= dt; p.skill -= dt; p.dodge -= dt; p.recoil -= dt; p.hit -= dt;
  p.invuln -= dt; p.afterDash -= dt;
  if (p.shieldTime > 0 && (p.shieldTime -= dt) <= 0) p.shield = 0;
  p.attackBuffer = input.attack ? BALANCE.attackBuffer : p.attackBuffer - dt;
  p.skillBuffer = input.skill ? BALANCE.attackBuffer : p.skillBuffer - dt;
  p.dashBuffer = input.dodge ? BALANCE.attackBuffer : p.dashBuffer - dt;
  const move = norm(input.move.x, input.move.y);
  const aim = input.aim ?? sim.nearestEnemy();
  sim.aimPoint = aim;
  p.angle = aim && distance(aim, p) > 2 ? Math.atan2(aim.y - p.y, aim.x - p.x) : p.angle;
  if (!aim && (move.x || move.y)) p.angle = Math.atan2(move.y, move.x);
  if (p.dash <= 0 && p.dashBuffer > 0 && p.dodge <= 0) {
    p.dashBuffer = 0;
    p.dodge = sim.stats.dashCd;
    p.dash = sim.stats.dodgeTime;
    p.dashAngle = move.x || move.y ? Math.atan2(move.y, move.x) : p.angle;
    p.invuln = Math.max(p.invuln, p.dash + .08);
    p.afterDash = 1.04;
    p.blinkHit = null;
    sim.summary.dodges = boundedAdd(sim.summary.dodges, 1);
    sim.emit({ type: 'dodge', x: p.x, y: p.y, size: 70, angle: p.dashAngle, color: c.color });
  }
  if (p.dash <= 0 && p.skillBuffer > 0 && p.skill <= 0) {
    p.skillBuffer = 0;
    skill(sim, p.angle);
  }
  if (p.dash > 0) {
    const before = { x: p.x, y: p.y };
    const v = polar(p.dashAngle, (p.blinkHit ? 990 : BALANCE.dodgeSpeed) * dt);
    p.dash = Math.max(0, p.dash - dt);
    moveInArena(p, v.x, v.y);
    if (p.blinkHit) {
      for (const e of sim.enemies) {
        if (p.blinkHit.includes(e.serial) || e.hp <= 0 || segmentDistance(e.x, e.y, before, p) > 49 + e.radius) continue;
        p.blinkHit.push(e.serial);
        if (p.blinkHit.length === 1) p.dodge = Math.max(0, p.dodge - .19 * level(sim.build, 'sombra'));
        hurtEnemy(sim, e, p.blinkDamage, 22, p.dashAngle);
      }
    }
    p.moving = 1;
    return;
  }
  p.blinkHit = null;
  p.moving = Math.min(1, Math.hypot(input.move.x, input.move.y));
  moveInArena(p, move.x * p.moving * sim.stats.speed * dt, move.y * p.moving * sim.stats.speed * dt);
  if (p.attackBuffer > 0 && p.attack <= 0) {
    p.attackBuffer = 0;
    attack(sim, p.angle);
  }
}

function explodeOrb(sim: Simulation, orb: Missile): void {
  const radius = 88 * sim.stats.area;
  const ignite = level(sim.build, 'ignicao');
  for (const e of sim.enemies) {
    if (distance(e, orb) > radius + e.radius || e.hp <= 0 || e.born > 0) continue;
    hurtEnemy(sim, e, orb.damage, 19);
    if (ignite) {
      e.burn = 2; e.dot = orb.damage * .09 * ignite;
      if (level(sim.build, 'supernova')) sim.discover('constelacao');
    }
  }
  sim.emit({ type: 'burst', x: orb.x, y: orb.y, size: radius, color: orb.color });
}

function stepMissiles(sim: Simulation, list: Missile[], dt: number, hostile: boolean): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    const before = { x: m.x, y: m.y };
    m.x += dt * m.vx; m.y += dt * m.vy; m.life -= dt;
    m.traveled += Math.hypot(m.vx, m.vy) * dt;
    const collided = ARENA.pillars.some(p => segmentDistance(p.x, p.y, before, m) < p.r + m.radius * .55);
    const expired = m.life <= 0 || m.x < 15 || m.y < 15 || m.x > ARENA.width - 15 || m.y > ARENA.height - 15;
    if (hostile) {
      if (segmentDistance(sim.player.x, sim.player.y, before, m) < sim.player.radius + m.radius && !collided) {
        hurtPlayer(sim, m.damage);
        list.splice(i, 1);
      } else if (collided || expired) list.splice(i, 1);
      continue;
    }
    if (m.kind === 'orb') {
      const touched = sim.enemies.some(e => e.hp > 0 && e.born <= 0 && segmentDistance(e.x, e.y, before, m) < e.radius + m.radius);
      if (collided || expired || touched) {
        explodeOrb(sim, m);
        list.splice(i, 1);
      }
      continue;
    }
    if (collided || expired) { list.splice(i, 1); continue; }
    const targets = sim.enemies.filter(e => e.hp > 0 && e.born <= 0 && !m.hits.includes(e.serial) && segmentDistance(e.x, e.y, before, m) < e.radius + m.radius);
    targets.sort((a, b) => distance(a, before) - distance(b, before));
    for (const e of targets) {
      if (!m.pierce) break;
      m.hits.push(e.serial); m.pierce--;
      const distant = m.kind === 'arrow' && m.traveled >= 240 ? level(sim.build, 'distancia') : 0;
      hurtEnemy(sim, e, m.damage * (1 + .18 * distant), m.kind === 'spectral' ? 37 : 12, Math.atan2(m.vy, m.vx));
      if (distant && m.hits.length >= 2) sim.discover('caca');
      const bleed = m.kind === 'knife' ? level(sim.build, 'ferida') : 0;
      if (bleed) { e.burn = 2; e.dot = Math.max(e.dot, m.damage * .12 * bleed); }
    }
    if (!m.pierce) list.splice(i, 1);
  }
}

export function stepCombat(sim: Simulation, dt: number): void {
  stepMissiles(sim, sim.friendly, dt, false);
  stepMissiles(sim, sim.hostile, dt, true);
  const v = sim.vortex;
  if (!v) return;
  v.life -= dt; v.tick -= dt;
  for (const e of sim.enemies) {
    if (distance(e, v) > v.radius + e.radius || e.hp <= 0 || e.born > 0 || e.dash > 0) continue;
    const n = norm(v.x - e.x, v.y - e.y);
    if (ENEMIES[e.id].behavior !== 'boss') moveInArena(e, n.x * 96 * dt, n.y * 96 * dt);
    if (v.life <= 0) hurtEnemy(sim, e, v.damage * (1 + v.power * .17), 39);
    else if (v.tick <= 0) hurtEnemy(sim, e, v.damage * .17);
  }
  if (v.tick <= 0) v.tick += .42;
  if (v.life <= 0) {
    sim.emit({ type: 'burst', x: v.x, y: v.y, size: v.radius, color: '#c19bf4' });
    sim.vortex = null;
  }
}
