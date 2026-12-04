import { CLASSES_DATA, ENEMIES } from './data';
import { clamp, TAU } from './math';
import type { Enemy, Player } from './model';
import { disc, line, pathPoly, ring } from './scenery';
import type { ClassId } from './types';

type G = CanvasRenderingContext2D;
function plate(g: G, pts: number[][], color: string, edge = '#100d17'): void {
  pathPoly(g, pts); g.fillStyle = color; g.fill(); g.strokeStyle = edge; g.lineWidth = 1.3; g.stroke();
}
function shadow(g: G, w: number, h: number): void {
  g.beginPath(); g.ellipse(1, 7, w, h, 0, 0, TAU); g.fillStyle = '#09060caa'; g.fill();
}
function legs(g: G, time: number, moving: number, color: string, size = 1): void {
  const step = Math.sin(time * 18) * 6 * moving;
  for (const side of [-1, 1]) plate(g, [[-6 * size, side * 4 * size], [step * side + 6, side * 7 * size], [step * side + 5, side * 11 * size], [-8 * size, side * 10 * size]], color);
}
export function drawPlayer(g: G, p: Player, id: ClassId, time: number, flashes: boolean): void {
  const c = CLASSES_DATA[id];
  g.save(); g.translate(p.x, p.y);
  shadow(g, 22, 13);
  ring(g, 0, 0, 20, c.color + '70', 1.4);
  if (p.shield > 0) ring(g, 0, 0, 24, '#c9e9ff9e', 2);
  if (p.invuln > 0 && p.dash <= 0) ring(g, 0, 0, 23, p.hit > 0 ? '#ffd4d9a0' : '#fcdfbd49', 1.5);
  const a = p.dash > 0 ? p.dashAngle : p.angle;
  g.rotate(a);
  g.translate(p.recoil > 0 ? -Math.sin(p.recoil / .22 * Math.PI) * 4 : 0, 0);
  if (p.dash > 0) g.scale(1.29, .84);
  const cloak = { guerreiro: '#714042', arqueira: '#395a48', mago: '#604676', ladina: '#6b394f' }[id];
  const metal = { guerreiro: '#aaa39e', arqueira: '#788777', mago: '#a58eaa', ladina: '#977384' }[id];
  const wobble = Math.sin(time * 13) * p.moving * 3;
  legs(g, time, p.moving, '#342b3b');
  plate(g, [[-1, -13], [10, -10], [12, 6], [-1, 12], [-19 - p.moving * 5, 9 + wobble], [-15, 0], [-21, -9 + wobble]], cloak);
  line(g, [[-5, -9], [-13, -4], [-18, -6 + wobble]], c.color + '73');
  plate(g, [[-6, -13], [7, -13], [13, -5], [12, 8], [4, 15], [-7, 9]], metal);
  if (id === 'guerreiro') {
    plate(g, [[-8, -16], [2, -20], [12, -14], [8, -8], [-3, -9]], '#8b7a77');
    plate(g, [[-7, 10], [5, 9], [13, 16], [3, 21], [-9, 17]], '#9b8b83');
    line(g, [[-4, 12], [5, 12], [10, 16]], '#e1bb82', 1.5);
    const sword = p.recoil > 0 ? 9 + Math.sin(p.recoil / .22 * Math.PI) * 8 : 7;
    plate(g, [[sword, -19], [sword + 29, -16], [sword + 36, -12], [sword + 26, -9], [sword, -12]], '#c7c3d0');
    line(g, [[sword + 5, -16], [sword + 29, -13]], '#f8ead8', 1.5);
    line(g, [[sword, -22], [sword, -8]], '#e0aa61', 3);
  } else if (id === 'arqueira') {
    g.beginPath(); g.moveTo(9, -20); g.quadraticCurveTo(38, 0, 9, 20);
    g.strokeStyle = '#ddc090'; g.lineWidth = 2.4; g.stroke();
    line(g, [[9, -20], [13, 0], [9, 20]], '#b1d1bb', 1);
    line(g, [[8, 0], [31, 0]], '#dbead7', 1.4);
  } else if (id === 'mago') {
    line(g, [[-12, 16], [29, 16]], '#d0ae84', 3);
    plate(g, [[24, 16], [29, 10], [39, 14], [32, 22]], '#c28bfa', '#f2d0ff');
    ring(g, 31, 16, 9, '#d8a2ff60');
  } else {
    for (const side of [-1, 1]) plate(g, [[5, side * 14], [24, side * 15], [31, side * 10], [23, side * 19], [8, side * 18]], '#f2c7c2');
  }
  disc(g, 5, -1, id === 'guerreiro' ? 9 : 8, id === 'guerreiro' ? '#beb2a4' : cloak);
  if (id === 'guerreiro') {
    line(g, [[1, -7], [11, -4], [10, 5]], '#eccb9e', 1.6);
    line(g, [[9, -4], [9, 4]], '#362b35', 2);
  } else {
    plate(g, [[6, -7], [13, -3], [12, 4], [6, 6]], id === 'mago' ? '#ded6d4' : '#cda6a6');
    line(g, [[7, -9], [13, -4], [13, 4], [6, 7]], c.color, 1.5);
  }
  if (flashes && p.hit > 0) {
    g.globalAlpha = clamp(p.hit * 2.5, 0, .5);
    disc(g, 0, 0, 15, '#ffdbe2');
  }
  g.restore();
}

export function drawEnemy(g: G, e: Enemy, time: number, flashes: boolean): void {
  const spec = ENEMIES[e.id], color = spec.color, size = e.radius / 17;
  g.save(); g.translate(e.x, e.y);
  const birth = clamp(1 - e.born / .29, .14, 1);
  g.globalAlpha = birth;
  shadow(g, e.radius * 1.2, e.radius * .65);
  if (e.elite) {
    ring(g, 0, 0, e.radius + 8, '#f2c07885', 2);
    g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffd184';
    g.fillText('♜', 0, -e.radius - 14);
  }
  if (e.phaseTime > 0) ring(g, 0, 0, e.radius + 14 + Math.sin(time * 11) * 5, '#efacf7', 3);
  g.save(); g.rotate(e.dash > 0 ? e.dashAngle : e.angle); g.scale(size, size);
  if (e.dash > 0) g.scale(1.13, .9);
  const stride = e.moving * Math.sin(time * 10 + e.serial);
  legs(g, time + e.serial * .13, e.moving, '#281c29', .9);
  if (spec.behavior === 'chase') {
    plate(g, [[-14, -4], [-10, -8], [3, -12], [10, -8], [9, 7], [0, 12], [-9, 8], [-15, 11]], '#68414c');
    plate(g, [[-3, -8], [12 + stride * 3, -16], [18, -14], [16, -10], [5, -4]], '#ac8074');
    plate(g, [[-4, 7], [11 - stride * 3, 13], [18, 11], [17, 15], [7, 18]], '#946c66');
    disc(g, 8, 0, 7, '#b09589');
    line(g, [[11, -4], [13, 0], [11, 4]], '#ffb88e', 1.9);
  } else if (spec.behavior === 'rush') {
    plate(g, [[-15, -12], [-1, -14], [13, -11], [16, -5], [16, 6], [8, 13], [-12, 11], [-17, 2]], '#77463b');
    plate(g, [[-4, -8], [10, -10], [17, -5], [19, 0], [16, 6], [8, 10], [-5, 8]], '#a46c4c');
    for (const sign of [-1, 1]) {
      plate(g, [[9, sign * 6], [21, sign * 9], [21, sign * 15], [16, sign * 13], [11, sign * 10]], '#e4b787');
      disc(g, 14, sign * 3.8, 1.9, '#ffb575');
    }
  } else if (spec.behavior === 'support' || spec.behavior === 'ranged') {
    const support = spec.behavior === 'support';
    plate(g, [[-20, -14], [-7, -12], [2, -11], [10, -8], [14, 0], [9, 10], [1, 13], [-19, 16], [-15, 4], [-20, 2]], support ? '#305c58' : '#50375e');
    plate(g, [[0, -8], [9, -9], [15, 0], [10, 7], [1, 7]], support ? '#738f80' : '#8766a0');
    line(g, [[-15, 15], [20, 15]], support ? '#a0b39b' : '#a697b4', 2);
    disc(g, 19, 15, 4.5, color);
    disc(g, 5, 0, 5, '#241c30');
    line(g, [[10, -3], [12, 0], [10, 3]], color, 1.7);
    if (support) ring(g, 4, 0, 10, '#a5ebcc77', 1.4);
  } else {
    const second = e.phase === 2;
    plate(g, [[-23, -15], [3, -13], [10, -7], [14, 8], [4, 14], [-21, 19], [-16, 8], [-27, 8], [-20, -1]], second ? '#793a61' : '#4f344f');
    plate(g, [[-8, -10], [2, -17], [12, -14], [17, -5], [14, 12], [3, 17], [-11, 11]], '#534655', '#15101d');
    for (const side of [-1, 1]) {
      plate(g, [[-6, side * 8], [-7, side * 17], [4, side * 22], [12, side * 18], [10, side * 9]], second ? '#b26787' : '#8b7682');
      plate(g, [[10, side * 5], [17, side * 11], [24, side * 10], [17, side * 3]], '#c393a9');
    }
    plate(g, [[0, -7], [12, -7], [17, 0], [13, 7], [1, 9]], '#261e32');
    line(g, [[11, -5], [16, 0], [12, 5]], second ? '#ff87bf' : color, 2.2);
    line(g, [[9, -19], [32, -20]], '#b48f95', 3.5);
    plate(g, [[29, -26], [34, -27], [38, -18], [35, -13], [28, -16]], '#d9a990');
  }
  if (flashes && e.hurt > 0) {
    g.globalAlpha = clamp(e.hurt * 3.3, 0, .42);
    disc(g, 0, 0, 13, '#ffe0da');
  }
  g.restore();
  if (e.hp < e.maxHp || e.elite) {
    const w = e.radius * 2.1;
    g.fillStyle = '#100b15e8'; g.fillRect(-w / 2 - 1, -e.radius - 9, w + 2, 5);
    g.fillStyle = e.elite ? '#e8a758' : '#dd8c8b'; g.fillRect(-w / 2, -e.radius - 8, w * e.hp / e.maxHp, 3);
  }
  g.restore();
}
