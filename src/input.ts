import { clamp } from './math';
import type { Input, Vec } from './types';

const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];
const UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'];

export class Controls {
  readonly keys = new Set<string>();
  readonly touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  private thumb: number | null = null;
  private touchMove: Vec = { x: 0, y: 0 };
  private pointer: Vec | null = null;
  private pointerDown = false;
  private pointerTime = -Infinity;
  private skill = false;
  private dodge = false;
  private attackTap = false;
  private stickCenter: Vec = { x: 0, y: 0 };
  private readonly handle: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly stick: HTMLElement;
  private readonly isPlaying: () => boolean;

  constructor(canvas: HTMLCanvasElement, stick: HTMLElement, isPlaying: () => boolean) {
    this.canvas = canvas; this.stick = stick; this.isPlaying = isPlaying;
    this.handle = stick.querySelector<HTMLElement>('.joystick-knob')!;
    window.addEventListener('keydown', e => {
      if (!this.isPlaying() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (BLOCKED.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodge = true;
      if (e.code === 'KeyQ' || e.code === 'KeyE') this.skill = true;
      if (e.code === 'Space') this.attackTap = true;
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId === this.thumb) { this.moveJoystick(e); return; }
      if (e.pointerType !== 'mouse') return;
      this.pointer = { x: e.clientX, y: e.clientY }; this.pointerTime = performance.now();
    });
    canvas.addEventListener('pointerdown', e => {
      if (!this.isPlaying()) return;
      if (e.pointerType === 'touch') {
        if (this.thumb === null) this.startJoystick(e);
        return;
      }
      if (e.pointerType !== 'mouse') return;
      this.pointer = { x: e.clientX, y: e.clientY }; this.pointerTime = performance.now();
      if (e.button === 2) { this.skill = true; return; }
      if (e.button !== 0) return;
      this.pointerDown = true; this.attackTap = true;
      canvas.setPointerCapture(e.pointerId);
    });
    const releasePointer = (e: PointerEvent) => {
      if (e.pointerId === this.thumb) this.resetJoystick();
      if (e.pointerType === 'mouse') this.pointerDown = false;
    };
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
    canvas.addEventListener('lostpointercapture', releasePointer);
    canvas.addEventListener('contextmenu', e => { if (this.isPlaying()) e.preventDefault(); });
  }
  private startJoystick(e: PointerEvent): void {
    this.stickCenter = { x: e.clientX, y: e.clientY };
    const origin = this.canvas.getBoundingClientRect();
    this.stick.style.left = e.clientX - origin.left + 'px';
    this.stick.style.top = e.clientY - origin.top + 'px';
    this.thumb = e.pointerId;
    this.canvas.setPointerCapture(e.pointerId);
    this.moveJoystick(e);
    this.stick.hidden = false;
    e.preventDefault();
  }
  private moveJoystick(e: PointerEvent): void {
    const x = e.clientX - this.stickCenter.x, y = e.clientY - this.stickCenter.y;
    const distance = Math.max(30, Math.hypot(x, y));
    this.touchMove = { x: x / distance, y: y / distance };
    this.handle.style.transform = `translate(${this.touchMove.x * 28}px, ${this.touchMove.y * 28}px)`;
    this.stick.classList.add('held');
  }
  private resetJoystick(): void {
    const thumb = this.thumb;
    this.thumb = null;
    if (thumb !== null && this.canvas.hasPointerCapture(thumb)) this.canvas.releasePointerCapture(thumb);
    this.touchMove = { x: 0, y: 0 };
    this.stick.hidden = true;
    this.handle.style.transform = ''; this.stick.classList.remove('held');
  }
  triggerAttack(): void { this.attackTap = true; }
  triggerSkill(): void { this.skill = true; }
  triggerDodge(): void { this.dodge = true; }
  reset(): void {
    this.keys.clear(); this.pointerDown = false; this.pointer = null; this.pointerTime = -Infinity;
    this.dodge = false; this.skill = false; this.attackTap = false; this.resetJoystick();
  }
  pull(toWorld: (x: number, y: number) => Vec, autoAim: boolean, player: Vec & { angle: number }): Input {
    const axis = (positive: string[], negative: string[]) =>
      Number(positive.some(key => this.keys.has(key))) - Number(negative.some(key => this.keys.has(key)));
    const move = { x: clamp(axis(RIGHT, LEFT) + this.touchMove.x, -1, 1), y: clamp(axis(DOWN, UP) + this.touchMove.y, -1, 1) };
    let aim: Vec | null = null;
    if (this.pointer && (this.pointerDown || performance.now() - this.pointerTime < 4200)) aim = toWorld(this.pointer.x, this.pointer.y);
    else if (!autoAim && !this.touch) {
      const angle = move.x || move.y ? Math.atan2(move.y, move.x) : player.angle;
      aim = { x: player.x + Math.cos(angle) * 370, y: player.y + Math.sin(angle) * 370 };
    }
    const result = { move, aim, attack: this.touch || this.pointerDown || this.keys.has('Space') || this.attackTap, skill: this.skill, dodge: this.dodge };
    this.skill = false; this.dodge = false; this.attackTap = false;
    return result;
  }
}
