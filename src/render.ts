import { ARENA, CLASSES_DATA, ENEMIES } from './data';
import { clamp, polar, rng, TAU } from './math';
import type { Effect, Hazard, Missile } from './model';
import { disc, line, makeFloor, pathPoly, ring, torches } from './scenery';
import type { Simulation } from './sim';
import { drawEnemy, drawPlayer } from './sprites';
import type { Preferences, Vec } from './types';

type G = CanvasRenderingContext2D;
type Spark = Vec & { vx: number; vy: number; time: number; max: number; color: string; size: number };
type VisibleEffect = Effect & { time: number; max: number };

function warning(g: G, z: Hazard, flashes: boolean): void {
  const fraction = clamp(1 - z.delay / z.total, 0, 1);
  const danger = z.action !== 'heal';
  g.save();
  g.translate(z.x, z.y); g.rotate(z.angle);
  g.strokeStyle = z.color;
  g.lineWidth = danger ? 2.4 : 1.6;
  g.fillStyle = z.color + (fraction > .76 ? '43' : '21');
  g.beginPath();
  if (z.shape === 'line') {
    g.roundRect(-z.width, -z.width, z.radius + z.width * 2, z.width * 2, z.width);
  } else if (z.shape === 'fan') {
    g.moveTo(0, 0); g.arc(0, 0, z.radius, -z.width, z.width); g.closePath();
  } else {
    g.arc(0, 0, z.radius, 0, TAU);
    if (z.shape === 'ring') g.arc(0, 0, z.width, 0, TAU, true);
  }
  g.fill('evenodd');
  g.setLineDash(danger ? [9, 5] : [4, 7]); g.stroke(); g.setLineDash([]);
  g.strokeStyle = fraction > .70 ? '#fff0d9' : z.color;
  g.lineWidth = 3.1;
  g.beginPath();
  if (z.shape === 'line') {
    g.moveTo(10, 0); g.lineTo(Math.max(10, z.radius * fraction), 0);
    for (let x = 52; x < z.radius; x += 53) {
      g.moveTo(x - 9, -6); g.lineTo(x, 0); g.lineTo(x - 9, 6);
    }
  } else if (z.shape === 'fan') {
    g.arc(0, 0, z.radius * fraction, -z.width, z.width);
  } else {
    g.arc(0, 0, z.radius - 5, -Math.PI / 2, -Math.PI / 2 + TAU * fraction);
  }
  g.stroke();
  g.rotate(-z.angle);
  if (danger) {
    disc(g, 0, 0, 13, '#160e1ce6');
    ring(g, 0, 0, 13, z.color, 1.4);
    g.fillStyle = flashes && fraction > .84 ? '#fff9e7' : z.color;
    g.font = 'bold 17px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('!', 0, 1);
  }
  g.restore();
}

function drawMissile(g: G, m: Missile, hostile: boolean): void {
  g.save(); g.translate(m.x, m.y); g.rotate(Math.atan2(m.vy, m.vx));
  const span = m.kind === 'spectral' ? 46 : hostile ? 24 : 22;
  const path = g.createLinearGradient(-span, 0, 8, 0);
  path.addColorStop(0, m.color + '00'); path.addColorStop(1, m.color + 'dd');
  pathPoly(g, [[-span, 0], [0, -m.radius * .7], [m.radius, 0], [0, m.radius * .7]]);
  g.fillStyle = path; g.fill();
  if (hostile || m.kind === 'orb') {
    disc(g, 0, 0, m.radius + 4, m.color + '45');
    disc(g, 0, 0, m.radius, m.color);
    disc(g, 1, 0, m.radius * .45, '#fff1e9');
    if (hostile) ring(g, 0, 0, m.radius + 2, '#fff0d9', 1.2);
  } else {
    line(g, [[-span * .7, 0], [m.radius, 0]], '#fff4dc', m.kind === 'spectral' ? 3.6 : 1.8);
  }
  g.restore();
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly g: G;
  readonly floor = makeFloor();
  readonly random = rng(0xfa0e42);
  readonly embers = Array.from({ length: 29 }, () => ({
    x: this.random() * ARENA.width, y: this.random() * ARENA.height,
    speed: 4 + this.random() * 10, r: 1 + this.random() * 1.7,
  }));
  width = 1;
  height = 1;
  dpr = 1;
  scale = 1;
  left = 0;
  top = 0;
  time = 0;
  spriteTime = 0;
  impactStop = 0;
  shake = 0;
  shakeUntil = 0;
  effects: VisibleEffect[] = [];
  sparks: Spark[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false })!;
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.width = rect.width; this.height = rect.height;
    this.dpr = Math.min(devicePixelRatio || 1, this.width < 650 ? 1.5 : 1.7);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }
  worldPoint(clientX: number, clientY: number): Vec {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left - this.left) / this.scale, y: (clientY - r.top - this.top) / this.scale };
  }
  reset(): void {
    this.effects = []; this.sparks = []; this.impactStop = 0; this.shake = 0; this.shakeUntil = 0;
    this.resize();
  }
  effectsFor(events: Effect[], pref: Preferences): void {
    for (const e of events) {
      const big = e.type === 'burst' || e.type === 'phase';
      const heavy = big || e.type === 'hurt';
      if (heavy && pref.shake) {
        this.shake = e.type === 'phase' ? 6.7 : e.type === 'hurt' ? 4.1 : e.size >= 120 ? 3 : 1.2;
        this.shakeUntil = .19;
        this.impactStop = e.size >= 120 ? .046 : .025;
      }
      const life = e.type === 'phase' ? 1.24 : e.type === 'death' ? .67 : e.type === 'impact' ? .52 : big ? .43 : .3;
      if (this.effects.length < 96 && (e.type !== 'impact' || pref.particles)) this.effects.push({ ...e, max: life, time: life });
      if (!pref.particles || this.sparks.length >= 150) continue;
      const count = big ? 20 : e.type === 'death' ? 12 : e.type === 'impact' ? 4 : 6;
      for (let i = 0; i < count && this.sparks.length < 150; i++) {
        const v = polar(this.random() * TAU, 32 + this.random() * (big ? 162 : 78));
        const life = .18 + this.random() * .34;
        this.sparks.push({ x: e.x, y: e.y, vx: v.x, vy: v.y, color: e.color, size: 1 + this.random() * 2.4, time: life, max: life });
      }
    }
  }
  private drawEffects(dt: number, pref: Preferences): void {
    const g = this.g;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.time -= dt;
      if (p.time <= 0) { this.sparks.splice(i, 1); continue; }
      if (!pref.particles) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = p.time / p.max;
      line(g, [[p.x - p.vx * .06, p.y - p.vy * .06], [p.x, p.y]], p.color, p.size);
    }
    g.globalAlpha = 1;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.time -= dt;
      if (e.time <= 0) { this.effects.splice(i, 1); continue; }
      const t = e.time / e.max, a = e.angle ?? 0;
      g.save(); g.translate(e.x, e.y); g.globalAlpha = t;
      if (e.type === 'attack' && (e.value ?? 0) > 0) {
        const spread = e.value!;
        const r = e.size * (.72 + .24 * (1 - t));
        g.beginPath(); g.arc(0, 0, r, a - spread + (1 - t) * .4, a + spread * (.36 + .64 * (1 - t)));
        g.lineWidth = 9 * t + 2; g.strokeStyle = e.color + '8e'; g.stroke();
        g.lineWidth = 2; g.strokeStyle = '#fff4d9'; g.stroke();
      } else if (e.type === 'burst' || e.type === 'phase' || e.type === 'skill' || e.type === 'heal') {
        const r = e.size * (.25 + .75 * (1 - t));
        if (pref.flashes) disc(g, 0, 0, r, e.color + '26');
        ring(g, 0, 0, r, e.color, e.type === 'phase' ? 4.5 : 3);
        ring(g, 0, 0, r * .7, e.color + '72', 1.4);
      } else if (e.type === 'dodge') {
        g.rotate(a);
        for (let j = 0; j < 4; j++) line(g, [[-e.size * (1 - t) - j * 8, j * 8 - 12], [e.size * t - j * 12, j * 8 - 12]], e.color, 1 + t);
      } else if (e.type === 'death') {
        const lift = (1 - t) * -30;
        pathPoly(g, [[0, lift - e.size], [e.size * .75, lift], [0, lift + e.size * .8], [-e.size * .75, lift]]);
        g.fillStyle = e.color + '58'; g.fill(); g.strokeStyle = e.color; g.stroke();
      }
      if ((e.type === 'impact' || e.type === 'hurt' || e.type === 'heal') && e.value && (pref.particles || e.type === 'hurt')) {
        g.textAlign = 'center'; g.font = 'bold 15px Inter, sans-serif';
        g.strokeStyle = '#110914'; g.lineWidth = 3;
        const value = (e.type === 'heal' ? '+' : '') + e.value;
        const y = -23 - 26 * (1 - t);
        g.strokeText(value, e.type === 'impact' ? 11 : 0, y); g.fillStyle = e.color; g.fillText(value, e.type === 'impact' ? 11 : 0, y);
      }
      g.restore();
    }
  }

  draw(sim: Simulation, dt: number, pref: Preferences): void {
    const g = this.g, p = sim.player;
    this.time += dt;
    this.impactStop -= dt;
    if (this.impactStop <= 0) this.spriteTime += dt;
    const w = this.width, h = this.height;
    this.scale = w < 640 ? Math.min(w / 520, h / 565) : Math.min(w / 1190, h / 758);
    const visibleX = w / this.scale, visibleY = h / this.scale;
    const x = visibleX >= ARENA.width ? ARENA.width / 2 : clamp(p.x, visibleX / 2, ARENA.width - visibleX / 2);
    const y = visibleY >= ARENA.height ? ARENA.height / 2 : clamp(p.y, visibleY / 2, ARENA.height - visibleY / 2);
    const shake = pref.shake && this.shakeUntil > 0 ? this.shake * this.shakeUntil / .19 : 0;
    this.shakeUntil -= dt;
    this.left = w / 2 - x * this.scale + Math.sin(this.time * 112) * shake;
    this.top = h / 2 - y * this.scale + Math.cos(this.time * 127) * shake;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#0d0b12'; g.fillRect(0, 0, w, h);
    g.translate(this.left, this.top); g.scale(this.scale, this.scale);
    g.drawImage(this.floor, 0, 0);
    torches(g, this.time, pref.particles);
    if (pref.particles) {
      for (const ember of this.embers) {
        const y = (ember.y - this.time * ember.speed % ARENA.height + ARENA.height) % ARENA.height;
        disc(g, ember.x + Math.sin(this.time * .4 + ember.y) * 24, y, ember.r, '#f7bb7771');
      }
    }
    if (sim.plan.condition === 'eclipse') {
      g.fillStyle = '#110d262f'; g.fillRect(0, 0, ARENA.width, ARENA.height);
    }
    if (sim.vortex) {
      const v = sim.vortex;
      disc(g, v.x, v.y, v.radius, '#9457c62b');
      ring(g, v.x, v.y, v.radius, '#ce97ff9b', 2);
      for (let i = 0; i < 5; i++) {
        const a = this.time * 2.7 + i * TAU / 5;
        g.beginPath(); g.ellipse(v.x, v.y, v.radius * .84, v.radius * .28, a, 0, TAU);
        g.strokeStyle = '#c895f972'; g.lineWidth = 1.6; g.stroke();
      }
      disc(g, v.x, v.y, 13, '#e8c0ff');
    }
    for (const heart of sim.hearts) {
      const bob = Math.sin(this.time * 5 + heart.x) * 3;
      ring(g, heart.x, heart.y + 4, 14, '#a9ecc466');
      pathPoly(g, [[heart.x, heart.y - 12 + bob], [heart.x + 7, heart.y - 1 + bob], [heart.x, heart.y + 9 + bob], [heart.x - 7, heart.y - 1 + bob]]);
      g.fillStyle = '#96eac0'; g.fill(); g.strokeStyle = '#e1fde8'; g.stroke();
    }
    for (const t of sim.tells) {
      const r = ENEMIES[t.id].radius + 16, color = t.elite ? '#f9c777' : '#cc97f4';
      disc(g, t.x, t.y, r, color + '26');
      ring(g, t.x, t.y, r, color + 'b6', 1.5);
      g.beginPath(); g.arc(t.x, t.y, r - 5, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - t.time / t.total));
      g.strokeStyle = color; g.lineWidth = 3.2; g.stroke();
      line(g, [[t.x - 7, t.y], [t.x + 7, t.y]], color, 2); line(g, [[t.x, t.y - 7], [t.x, t.y + 7]], color, 2);
    }
    for (const m of sim.friendly) drawMissile(g, m, false);
    const sorted = [...sim.enemies].sort((a, b) => a.y - b.y);
    let playerDrawn = false;
    for (const e of sorted) {
      if (!playerDrawn && e.y > p.y) { drawPlayer(g, p, sim.classId, this.spriteTime, pref.flashes); playerDrawn = true; }
      drawEnemy(g, e, this.spriteTime, pref.flashes);
    }
    if (!playerDrawn) drawPlayer(g, p, sim.classId, this.spriteTime, pref.flashes);
    this.drawEffects(dt, pref);
    for (const zone of sim.hazards) if (zone.action === 'heal') warning(g, zone, pref.flashes);
    for (const zone of sim.hazards) if (zone.action !== 'heal') warning(g, zone, pref.flashes);
    for (const m of sim.hostile) drawMissile(g, m, true);
    if (sim.aimPoint && p.hp > 0 && !('serial' in sim.aimPoint)) {
      const target = sim.aimPoint, color = CLASSES_DATA[sim.classId].color;
      ring(g, target.x, target.y, 9, color + 'b9', 1.3);
      for (const a of [0, TAU / 4, TAU / 2, TAU * .75]) {
        const a1 = polar(a, 11), a2 = polar(a, 15);
        line(g, [[target.x + a1.x, target.y + a1.y], [target.x + a2.x, target.y + a2.y]], color, 1.3);
      }
    }
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (w < 640) this.edgeMarkers(sim);
    if (pref.flashes && p.hit > 0) {
      const flash = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .15, w / 2, h / 2, Math.hypot(w, h) * .55);
      flash.addColorStop(0, '#df333400'); flash.addColorStop(1, '#d6426488');
      g.globalAlpha = p.hit * 2.8; g.fillStyle = flash; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    }
  }

  private edgeMarkers(sim: Simulation): void {
    const g = this.g;
    const markers = [...sim.tells.map(t => ({ ...t, color: '#d1a0f7' })), ...sim.hazards.map(h => ({ ...h, color: h.color }))];
    for (const m of markers) {
      const x = m.x * this.scale + this.left, y = m.y * this.scale + this.top;
      if (x >= 14 && x <= this.width - 14 && y >= 44 && y <= this.height - 24) continue;
      const cx = clamp(x, 13, this.width - 13), cy = clamp(y, 49, this.height - 31);
      const a = Math.atan2(y - cy, x - cx);
      g.save(); g.translate(cx, cy); g.rotate(a);
      pathPoly(g, [[8, 0], [-6, -5], [-3, 0], [-6, 5]]);
      g.fillStyle = m.color; g.fill(); g.strokeStyle = '#0b0712'; g.stroke(); g.restore();
    }
  }
}
