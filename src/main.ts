import './style.css';
import { AudioBed } from './audio';
import { allowedCustomRank, buildCost, createCustomRun, customBudget, customError, customUpgrades, type CustomSetup } from './custom';
import { CLASSES_DATA, CONDITIONS, ENEMIES } from './data';
import { bindFullscreen, syncFullscreen } from './fullscreen';
import { Controls } from './input';
import { clamp, cycleOf } from './math';
import { Renderer } from './render';
import { getStats, level, UPGRADES_BY_ID } from './rewards';
import { applyReward, continueInfinite, newRun, Simulation, STEP } from './sim';
import { clearCheckpoint, preferences, readCheckpoint, readRanks, recordWave, writeCheckpoint, writePreferences } from './storage';
import type { ClassId, Mode, Save } from './types';
import { classCards, customPanel, customResultPanel, customUpgradeCards, fmt, numWave, pausePanel, recordsPanel, replacePanel, resultPanel, rewardsPanel, settingsPanel, timer } from './ui';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const menu = byId('menu'), game = byId('game'), dialog = byId<HTMLDialogElement>('modal'), modal = byId('modal-inner');
const canvas = byId<HTMLCanvasElement>('arena');
const healthFill = byId('health-fill'), healthText = byId('health-text'), healthMeter = byId('health-meter');
const bossHud = byId('boss'), bossFill = byId('boss-fill'), bossName = byId('boss-name'), bossPhase = byId('boss-phase'), bossPattern = byId('boss-pattern');
const remaining = byId('remaining'), banner = byId('wave-banner'), runTime = byId('run-time');
const resume = byId<HTMLButtonElement>('resume'), notice = byId('save-notice');
const attackAction = byId<HTMLButtonElement>('attack-action'), skillAction = byId<HTMLButtonElement>('skill-action'), dodgeAction = byId<HTMLButtonElement>('dodge-action');

type Screen = 'custom' | 'custom-result' | 'reward' | 'victory' | 'defeat' | 'pause' | 'settings' | 'records' | 'replace' | null;
let screen: Screen = null;
let backScreen: Screen = null;
let inGame = false;
let focusLost = false;
let recordMode: Mode = 'campanha';
let sim: Simulation | null = null;
let current: Save | null = null;
let message = '';
let checkpoint = readCheckpoint();
let selected: ClassId = checkpoint.save?.classId ?? 'guerreiro';
let custom = false;
let customSetup: CustomSetup = { wave: 1, classId: selected, build: {} };
let pref = preferences();
let accumulator = 0;
let lastFrame = 0;
let lastHud = -Infinity;
const audio = new AudioBed();
audio.setVolume(pref.volume);
const renderer = new Renderer(canvas);
const isPlaying = () => inGame && screen === null && sim?.status === 'active';
const controls = new Controls(canvas, byId('joystick'), isPlaying);
canvas.tabIndex = -1;
document.body.classList.toggle('is-touch', controls.touch);
if (controls.touch) byId('menu-keys').innerHTML = '<span>Toque e arraste na arena para mover. O ataque é automático.</span><span>Toque nos botões para usar a habilidade e esquivar.</span>';

byId('classes').innerHTML = classCards();
const cards = Array.from(document.querySelectorAll<HTMLButtonElement>('.class-card'));
function select(id: ClassId): void {
  selected = id;
  const c = CLASSES_DATA[id];
  for (const card of cards) card.setAttribute('aria-pressed', String(card.dataset.class === id));
  byId('selection-icon').textContent = c.icon;
  byId('selection-icon').style.setProperty('--accent', c.color);
  byId('selection-name').textContent = c.name;
  byId('selection-ability').textContent = c.skill.name + ' · ' + c.skill.description;
}
function refreshMenu(): void {
  resume.hidden = !checkpoint.save;
  if (checkpoint.save) resume.textContent = checkpoint.save.phase === 'victory' ? 'Retomar resumo' : checkpoint.save.phase === 'reward' ? 'Retomar recompensa' : 'Retomar onda ' + fmt(checkpoint.save.wave);
  notice.hidden = !checkpoint.corrupt;
  notice.textContent = checkpoint.corrupt ? 'Checkpoint inválido. Inicie uma nova vigília.' : '';
}
for (const card of cards) card.addEventListener('click', () => { audio.unlock(); audio.ui(); select(card.dataset.class as ClassId); });
select(selected); refreshMenu(); bindFullscreen();

function saveProgress(save: Save): void {
  checkpoint = { save, corrupt: false };
  if (!writeCheckpoint(save)) message = 'O armazenamento deste navegador está indisponível. O checkpoint fica disponível enquanto esta página estiver aberta.';
  refreshMenu();
}
function updateBattle(): void {
  if (!sim) return;
  const p = sim.plan, c = CLASSES_DATA[sim.classId];
  byId('mode-label').textContent = custom ? 'Modo Custom' : p.index <= 20 ? 'Campanha' : 'Run Infinita · ciclo ' + fmt(cycleOf(p.index));
  const wave = byId('wave-label');
  wave.textContent = p.index > 99999 ? 'Onda ' + p.index.toExponential(2).replace('.', ',') : 'Onda ' + numWave(p.index);
  wave.title = 'Onda ' + fmt(p.index);
  if (p.index <= 20 && !custom) wave.insertAdjacentHTML('beforeend', ' <small>/ 20</small>');
  byId('wave-title').textContent = p.title;
  byId('objective-label').textContent = p.objective;
  byId('battle-tip').textContent = message ? message + ' ' + p.tip : p.tip;
  byId('condition').hidden = !p.condition;
  byId('condition-label').textContent = p.condition ? CONDITIONS[p.condition].name : '';
  byId('vital-icon').textContent = c.icon;
  byId('vital-icon').style.setProperty('--accent', c.color);
  byId('vital-name').textContent = c.name;
  attackAction.querySelector('.action-icon')!.textContent = c.attack.icon;
  skillAction.querySelector('.action-icon')!.textContent = c.skill.icon;
  skillAction.title = c.skill.name;
  skillAction.setAttribute('aria-label', 'Habilidade: ' + c.skill.name);
  attackAction.title = c.attack.name;
  updateHud();
}
function syncAction(button: HTMLButtonElement, value: number, total: number, shortcut: string): void {
  const fraction = clamp(value / total, 0, 1);
  button.querySelector<HTMLElement>('.action-fill')!.style.transform = 'scaleY(' + fraction + ')';
  button.querySelector('.action-key')!.textContent = value > .1 ? value.toFixed(1).replace('.', ',') : shortcut;
  button.classList.toggle('cooling', fraction > 0);
  button.setAttribute('data-ready', String(fraction <= 0));
}
function updateHud(): void {
  if (!sim) return;
  const p = sim.player, b = sim.boss;
  healthText.textContent = Math.ceil(p.hp) + ' / ' + sim.stats.hp;
  healthMeter.setAttribute('aria-valuenow', String(Math.ceil(p.hp)));
  healthMeter.setAttribute('aria-valuemax', String(sim.stats.hp));
  healthFill.style.transform = 'scaleX(' + p.hp / sim.stats.hp + ')';
  remaining.textContent = String(sim.remaining);
  runTime.textContent = timer(sim.summary.elapsed);
  byId('shield').hidden = p.shield <= 0;
  byId('shield').textContent = p.shield > 0 ? '◇ ' + Math.ceil(p.shield) + ' escudo' : '';
  bossHud.hidden = !b;
  if (b) {
    bossName.textContent = ENEMIES[b.id].name;
    bossPhase.textContent = b.id === 'arauto' ? 'Fase ' + (b.phase === 2 ? 'II' : 'I') : b.elite ? 'Elite' : 'Guardião';
    bossFill.style.transform = 'scaleX(' + b.hp / b.maxHp + ')';
    byId('boss-track').setAttribute('aria-valuenow', String(Math.round(b.hp)));
    byId('boss-track').setAttribute('aria-valuemax', String(b.maxHp));
    bossPattern.textContent = b.labelTime > 0 ? b.label : 'Recuperação';
  }
  syncAction(attackAction, p.attack, sim.stats.attackCd, 'Espaço');
  syncAction(skillAction, p.skill, sim.stats.skillCd, 'Q');
  syncAction(dodgeAction, p.dodge, sim.stats.dashCd, 'Shift');
}

function show(next: Screen): void {
  screen = next;
  controls.reset();
  accumulator = 0;
  audio.combat(!!isPlaying());
  if (!next) {
    if (dialog.open) dialog.close();
    if (inGame) canvas.focus({ preventScroll: true });
    return;
  }
  dialog.className = next === 'reward' ? 'reward-dialog' : next === 'records' || next === 'custom' ? 'wide' : '';
  const html = {
    custom: () => customPanel(customSetup),
    'custom-result': () => customResultPanel(current!.wave, sim!.status === 'cleared'),
    reward: () => rewardsPanel(current!, message),
    victory: () => resultPanel(current!, current!.summary, true),
    defeat: () => resultPanel(current!, current!.summary, false),
    pause: () => pausePanel(focusLost),
    settings: () => settingsPanel(pref),
    records: () => recordsPanel(readRanks(), recordMode),
    replace: () => replacePanel(),
  };
  modal.innerHTML = html[next]();
  syncFullscreen();
  if (next === 'custom') updateCustom();
  if (!dialog.open) dialog.showModal();
  const focus = modal.querySelector<HTMLElement>(next === 'custom' || next === 'custom-result' || next === 'reward' || next === 'victory' || next === 'defeat' ? '#modal-title' : '.primary');
  focus?.focus({ preventScroll: true });
}
function menuScene(): void {
  inGame = false; custom = false; backScreen = null;
  menu.hidden = false; game.hidden = true;
  show(null); sim = null; current = null; message = '';
  refreshMenu();
  window.scrollTo(0, 0);
}
function prepare(save: Save, restore = false): void {
  current = save;
  if (!custom) select(save.classId);
  inGame = true; menu.hidden = true; game.hidden = false;
  if (restore) message = 'Checkpoint retomado.';
  sim = new Simulation(save);
  renderer.reset();
  updateBattle();
  renderer.draw(sim, 0, pref);
  window.scrollTo(0, 0);
  lastHud = -Infinity;
  banner.getAnimations().forEach(a => a.cancel());
  show(save.phase === 'ready' ? null : save.phase);
  if (save.phase === 'ready') announce('Onda ' + fmt(save.wave));
  if (save.phase === 'ready') message = '';
}
function announce(text: string): void {
  banner.textContent = text;
  banner.getAnimations().forEach(a => a.cancel());
  banner.animate(pref.flashes
    ? [{ opacity: 0, offset: 0 }, { opacity: 1, offset: .22 }, { opacity: 1, offset: .56 }, { opacity: 0, offset: 1 }]
    : [{ opacity: .9 }, { opacity: 0 }], { duration: 1850 });
}
function seed(): number { return crypto.getRandomValues(new Uint32Array(1))[0]; }

function updateCustom(): void {
  const stats = getStats(customSetup.classId, customSetup.build);
  const error = customError(customSetup);
  byId('custom-budget').textContent = `${fmt(buildCost(customSetup.build))} / ${fmt(customBudget(customSetup.wave))} escolhas usadas`;
  byId('custom-stats').textContent = `${fmt(stats.hp)} de vida · ×${stats.damage.toLocaleString('pt-BR', {maximumFractionDigits: 2})} de dano`;
  byId('custom-upgrades').innerHTML = customUpgradeCards(customSetup);
  byId('custom-feedback').textContent = error;
  modal.querySelector<HTMLButtonElement>('[data-action="custom-start"]')!.disabled = !!error;
}
function startCustom(): void {
  const save = createCustomRun(customSetup, seed());
  if (!save) return;
  custom = true;
  message = '';
  prepare(save);
}
function startRun(): void {
  const save = newRun(seed(), selected);
  message = '';
  saveProgress(save);
  prepare(save);
}
function finish(): void {
  if (!sim || !current) return;
  const cleared = sim.status === 'cleared';
  if (custom) {
    updateHud();
    show('custom-result');
    return;
  }
  current = sim.checkpoint();
  recordWave(sim.classId, sim.plan.index, current.summary, cleared);
  updateHud();
  if (cleared) {
    audio.clear();
    saveProgress(current);
    show(current.phase === 'victory' ? 'victory' : 'reward');
  } else {
    checkpoint = { save: null, corrupt: false };
    clearCheckpoint();
    refreshMenu();
    show('defeat');
  }
}
function pick(id: string): void {
  if (!current || screen !== 'reward') return;
  const next = applyReward(current, id);
  if (next === current) return;
  message = UPGRADES_BY_ID[id].name + ' incorporada à build.';
  saveProgress(next);
  prepare(next);
}
function pause(lost = false): void {
  if (isPlaying()) {
    focusLost = lost;
    show('pause');
  }
}
function options(kind: 'records' | 'settings'): void {
  if (kind === 'records' && sim) recordMode = sim.plan.index <= 20 ? 'campanha' : 'infinito';
  if (isPlaying()) pause();
  backScreen = screen;
  show(kind);
}
function escape(): void {
  if (screen === 'settings' || screen === 'records') show(backScreen);
  else if (screen === 'pause') show(null);
  else if (screen === 'replace' || screen === 'custom') show(null);
  else if (isPlaying()) pause();
}

byId('custom').addEventListener('click', () => { audio.unlock(); audio.ui(); show('custom'); });
byId('start').addEventListener('click', () => {
  audio.unlock(); audio.ui();
  if (checkpoint.save) show('replace'); else startRun();
});
resume.addEventListener('click', () => { if (checkpoint.save) { audio.unlock(); audio.ui(); prepare(checkpoint.save, true); } });
byId('records').addEventListener('click', () => { audio.unlock(); audio.ui(); options('records'); });
byId('settings').addEventListener('click', () => { audio.unlock(); audio.ui(); options('settings'); });
byId('pause').addEventListener('click', () => { audio.ui(); pause(); });
byId('brand').addEventListener('click', () => { audio.ui(); if (isPlaying()) pause(); else menuScene(); });

for (const [button, press] of [[skillAction, () => controls.triggerSkill()], [dodgeAction, () => controls.triggerDodge()]] as const) {
  button.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && isPlaying()) { e.preventDefault(); press(); }
  });
  button.addEventListener('click', () => { if (isPlaying()) { press(); canvas.focus({ preventScroll: true }); } });
}
attackAction.addEventListener('click', () => {
  if (isPlaying()) { controls.triggerAttack(); canvas.focus({ preventScroll: true }); }
});

dialog.addEventListener('cancel', e => { e.preventDefault(); if (!document.fullscreenElement) escape(); });
modal.addEventListener('click', e => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button || button.hasAttribute('data-fullscreen')) return;
  audio.unlock(); audio.ui();
  if (button.dataset.upgrade) { pick(button.dataset.upgrade); return; }
  switch (button.dataset.action) {
    case 'custom-start': startCustom(); break;
    case 'custom-close': show(null); break;
    case 'custom-retry': if (custom && current) prepare(current); break;
    case 'custom-edit': menuScene(); show('custom'); break;
    case 'menu': menuScene(); break;
    case 'unpause': show(null); break;
    case 'options': options('settings'); break;
    case 'close': show(backScreen); backScreen = null; break;
    case 'retry':
    case 'replace': startRun(); break;
    case 'infinite':
      if (current) {
        const next = continueInfinite(current);
        message = 'Sua build continua na Run Infinita.';
        saveProgress(next); prepare(next);
      }
      break;
    case 'record-campanha': recordMode = 'campanha'; show('records'); break;
    case 'record-infinito': recordMode = 'infinito'; show('records'); break;
  }
});
modal.addEventListener('input', e => {
  const input = e.target as HTMLInputElement;
  if (screen === 'custom' && input.id === 'custom-wave') {
    customSetup.wave = input.valueAsNumber;
    updateCustom();
    return;
  }
  if (screen !== 'settings') return;
  if (input.name === 'volume') {
    pref.volume = input.valueAsNumber / 100;
    byId('volume-value').textContent = input.value + '%';
    audio.setVolume(pref.volume);
  } else if (input.name === 'shake' || input.name === 'flashes' || input.name === 'particles' || input.name === 'autoAim') {
    pref[input.name] = input.checked;
  } else return;
  if (sim && inGame) renderer.draw(sim, 0, pref);
  writePreferences(pref);
});
modal.addEventListener('change', e => {
  const field = e.target as HTMLSelectElement;
  if (screen !== 'custom') return;
  if (field.id === 'custom-class') {
    customSetup.classId = field.value as ClassId;
    const allowed = new Set(customUpgrades(customSetup.classId).map(u => u.id));
    customSetup.build = Object.fromEntries(Object.entries(customSetup.build).filter(([id]) => allowed.has(id)));
    updateCustom();
  } else if (field.dataset.customRank) {
    const id = field.dataset.customRank;
    const value = Number(field.value);
    if (value <= Math.max(level(customSetup.build, id), allowedCustomRank(customSetup, id))) {
      if (value) customSetup.build[id] = value;
      else delete customSetup.build[id];
    }
    updateCustom();
    modal.querySelector<HTMLElement>(`[data-custom-rank="${id}"]`)?.focus({ preventScroll: true });
  }
});
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && !document.fullscreenElement) { e.preventDefault(); if (!e.repeat) escape(); }
  if (screen === 'reward' && current && /^[1-3]$/.test(e.key) && !e.repeat) {
    e.preventDefault(); pick(current.options[Number(e.key) - 1]);
  }
});
window.addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
new ResizeObserver(() => { if (inGame && sim && !isPlaying()) renderer.draw(sim, 0, pref); }).observe(canvas);

function frame(now: number): void {
  const dt = lastFrame ? Math.min(.10, (now - lastFrame) / 1000) : 0;
  lastFrame = now;
  if (isPlaying() && sim) {
    accumulator += dt;
    while (accumulator >= STEP && sim.status === 'active') {
      sim.step(controls.pull((x, y) => renderer.worldPoint(x, y), pref.autoAim, sim.player));
      accumulator -= STEP;
    }
    const events = sim.drainEvents();
    renderer.effectsFor(events, pref);
    audio.play(events);
    const transition = events.find(e => e.type === 'phase');
    if (transition?.text) announce(transition.text);
    if (now - lastHud > 81) { updateHud(); lastHud = now; }
    renderer.draw(sim, dt, pref);
    if (sim.status !== 'active') finish();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
