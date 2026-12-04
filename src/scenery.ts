import { ARENA } from './data';
import { rng, TAU } from './math';

export function pathPoly(ctx: CanvasRenderingContext2D, points: number[][]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
}
export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fillStyle = color; ctx.fill();
}
export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, width = 1): void {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, radius), 0, TAU); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
export function line(ctx: CanvasRenderingContext2D, points: number[][], color: string, width = 1): void {
  ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
}

function etch(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  const pool = ctx.createRadialGradient(0, 0, 12, 0, 0, r * 1.5);
  pool.addColorStop(0, '#794d871f'); pool.addColorStop(1, '#875ba900');
  disc(ctx, 0, 0, r * 1.5, '#00000000');
  ctx.fillStyle = pool; ctx.fill();
  for (const scale of [1.028, 1, .94, .66, .38, .22]) ring(ctx, 0, 0, r * scale, scale === 1 ? '#86687a6b' : '#6f577141', scale === 1 ? 2 : 1);
  for (let i = 0; i < 32; i++) {
    ctx.rotate(TAU / 32);
    const large = i % 4 === 0;
    line(ctx, [[0, r * .955], [0, r * .992]], '#ba967454', large ? 2 : 1);
    if (!large) continue;
    pathPoly(ctx, [[0, r * .89], [7, r * .82], [0, r * .76], [-7, r * .82]]);
    ctx.strokeStyle = '#99748b80'; ctx.stroke();
  }
  ctx.rotate(Math.PI / 4);
  for (let i = 0; i < 4; i++) {
    pathPoly(ctx, [[0, -r * .81], [r * .27, -r * .28], [0, r * .15], [-r * .27, -r * .28]]);
    ctx.strokeStyle = '#7b5a8369'; ctx.lineWidth = 2; ctx.stroke();
    ctx.rotate(Math.PI / 2);
  }
  pathPoly(ctx, [[0, -31], [16, 0], [0, 31], [-16, 0]]);
  ctx.fillStyle = '#dca8f418'; ctx.fill(); ctx.strokeStyle = '#bd7ed286'; ctx.stroke();
  ctx.restore();
}

export function makeFloor(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const { width, height, bounds, pillars } = ARENA;
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d')!;
  const random = rng(0xbbaef90);
  g.fillStyle = '#111019'; g.fillRect(0, 0, width, height);
  for (let row = 0; row < 20; row++) {
    for (let col = -1; col < 22; col++) {
      const x = col * 58 + row % 2 * 29, y = row * 40;
      const value = Math.floor(28 + random() * 16);
      pathPoly(g, [[x + 2, y + 2], [x + 53 + random() * 3, y + 1], [x + 57, y + 36], [x + 2 + random() * 4, y + 38]]);
      g.fillStyle = `rgb(${value},${value - 4},${value + 6})`; g.fill();
      line(g, [[x + 4, y + 36], [x + 52, y + 37]], '#09091088', 1);
      line(g, [[x + 5, y + 3], [x + 53, y + 3]], '#87647a29');
      if (random() < .31) {
        const crack = x + 13 + random() * 32;
        line(g, [[crack, y + 2], [crack - 4, y + 14], [crack + 5, y + 20], [crack + 2, y + 32]], '#0f0d1566', .9);
      }
    }
  }
  for (let i = 0; i < 10600; i++) {
    const x = random() * width, y = random() * height;
    g.fillStyle = i % 3 ? '#d5b3bd0a' : '#0605092b';
    g.fillRect(x, y, 1 + random() * 2, 1);
  }
  const rim = g.createRadialGradient(600, 390, 128, 600, 390, 688);
  rim.addColorStop(0, '#9c6f9624'); rim.addColorStop(.59, '#17121c06'); rim.addColorStop(1, '#05050be6');
  g.fillStyle = rim; g.fillRect(0, 0, width, height);
  g.strokeStyle = '#08070e'; g.lineWidth = 27;
  g.strokeRect(bounds.x - 14, bounds.y - 12, bounds.right - bounds.x + 28, bounds.bottom - bounds.y + 24);
  g.strokeStyle = '#3d3243'; g.lineWidth = 3;
  g.strokeRect(bounds.x - 3, bounds.y - 3, bounds.right - bounds.x + 6, bounds.bottom - bounds.y + 6);
  g.strokeStyle = '#62475b65'; g.lineWidth = 1;
  g.strokeRect(bounds.x + 7, bounds.y + 7, bounds.right - bounds.x - 14, bounds.bottom - bounds.y - 14);
  for (let i = 0; i < 115; i++) {
    const side = i % 4, t = random();
    const x = side < 2 ? 36 + side * 1128 + random() * 22 : 50 + t * 1100;
    const y = side < 2 ? 53 + t * 670 : 22 + (side - 2) * 720 + random() * 19;
    pathPoly(g, [[x - 7, y + 2], [x - 2, y - 8], [x + 7, y - 7], [x + 12, y + 3], [x + 5, y + 7]]);
    g.fillStyle = i % 4 === 0 ? '#26202b' : '#19141f'; g.fill();
  }
  etch(g, 600, 394, 187);
  for (const p of pillars) {
    const gl = g.createRadialGradient(p.x, p.y, 5, p.x, p.y, 112);
    gl.addColorStop(0, '#d589452e'); gl.addColorStop(1, '#f0913200');
    g.fillStyle = gl; g.fillRect(p.x - 112, p.y - 112, 224, 224);
    g.save(); g.translate(p.x + 9, p.y + 11); g.rotate(.46);
    g.beginPath(); g.ellipse(0, 0, p.r + 16, p.r * .72, 0, 0, TAU); g.fillStyle = '#050409a0'; g.fill();
    g.restore();
    g.save(); g.translate(p.x, p.y);
    const r = p.r;
    for (const [offset, scale, color] of [[11, 1.13, '#100d17'], [4, 1.05, '#302636'], [-4, .96, '#5a4652'], [-10, .77, '#2d2534'], [-18, .73, '#68505c']] as const) {
      pathPoly(g, Array.from({ length: 8 }, (_, i) => {
        const a = (i + .5) * TAU / 8;
        return [Math.cos(a) * r * scale, Math.sin(a) * r * scale * .72 + offset];
      }));
      g.fillStyle = color; g.fill(); g.strokeStyle = '#16121d'; g.lineWidth = 1.3; g.stroke();
    }
    line(g, [[-r * .48, -r * .86], [-r * .12, -r * .62], [-r * .26, -9], [9, -6]], '#211a26', 2);
    line(g, [[-r * .74, 3], [-r * .33, 12], [r * .37, 12]], '#8d687747', 1.3);
    g.restore();
  }
  for (const x of [74, 414, 786, 1126]) {
    for (const y of [81, 700]) {
      disc(g, x, y + 4, 12, '#0c0a12'); ring(g, x, y + 4, 10, '#6b514e', 2);
    }
  }
  return canvas;
}

export function torches(ctx: CanvasRenderingContext2D, time: number, particles: boolean): void {
  for (const x of [74, 414, 786, 1126]) {
    for (const y of [81, 700]) {
      const f = particles ? Math.sin(time * 7.3 + x * .132 + y) * .12 + Math.sin(time * 16.1 + y) * .06 : 0;
      const r = 65 + f * 21;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, '#ffba6961'); g.addColorStop(.28, '#f5925138'); g.addColorStop(1, '#dd663200');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      ctx.beginPath(); ctx.ellipse(x, y + 6, 7, 3, 0, 0, TAU); ctx.fillStyle = '#af746b'; ctx.fill();
      pathPoly(ctx, [[x - 5, y + 3], [x - 6 + f * 9, y - 4], [x + f * 19, y - 15 - f * 12], [x + 4, y - 5], [x + 5, y + 2]]);
      ctx.fillStyle = '#f5a258'; ctx.fill();
      pathPoly(ctx, [[x - 3, y + 3], [x + f * 5, y - 8], [x + 3, y + 3]]);
      ctx.fillStyle = '#ffddb0'; ctx.fill();
    }
  }
}
