import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.env.VIGILIA_URL ?? 'http://127.0.0.1:3000/';
const bin = process.env.CHROMIUM ?? '/usr/bin/chromium';
const captures = process.env.VIGILIA_CAPTURAS;
if (captures) await mkdir(captures, { recursive: true });
const tmp = await mkdtemp(join(tmpdir(), 'vigilia-qa-'));
let fixturesPath = process.env.VIGILIA_FIXTURES;
if (!fixturesPath) {
  fixturesPath = join(tmp, 'fixtures.json');
  const sim = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/verificar.ts'], { env: { ...process.env, VIGILIA_FIXTURES: fixturesPath }, encoding: 'utf8' });
  if (sim.status !== 0) throw new Error(sim.stderr);
}
const fixtures = JSON.parse(await readFile(fixturesPath, 'utf8'));
const saveKey = 'vigilia:v1:checkpoint';
const prefsKey = 'vigilia:v1:preferencias';
const browser = await chromium.launch({ executablePath: bin, headless: true, args: ['--disable-dev-shm-usage'] });
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true };
const errors = [];
const metrics = {};
const ids = ['guerreiro', 'arqueira', 'mago', 'ladina'];
const sceneTimeout = { timeout: 10000 };

function protect(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
}
async function timeDriver(page) {
  const at = new Date('2026-12-04T17:00:00Z');
  await page.clock.install({ time: at });
  await page.clock.pauseAt(new Date(at.getTime() + 1000));
}
async function snap(page, file, full = false) {
  if (captures) await page.screenshot({ path: join(captures, file + '.png'), fullPage: full });
}
async function activeBattle(page) {
  await page.locator('#game').waitFor({ state: 'visible', ...sceneTimeout });
  await page.locator('#modal').waitFor({ state: 'hidden', ...sceneTimeout });
}
async function forceSave(page, save) {
  await page.evaluate(([key, v]) => localStorage.setItem(key, JSON.stringify(v)), [saveKey, save]);
  await page.reload();
}
async function forcedPlay(page, save) {
  await forceSave(page, save);
  await page.locator('#resume').click();
  await activeBattle(page);
}
const ready = (page, selector) => page.locator(selector).getAttribute('data-ready');

try {
  for (const profile of [desktop, phone]) {
    const context = await browser.newContext(profile);
    const page = await context.newPage();
    protect(page);
    await page.goto(root);
    const hub = page.locator('.topbar [data-fullscreen]');
    const pause = page.locator('#modal [data-fullscreen]');
    const press = button => profile.hasTouch ? button.tap() : button.click();
    const state = active => page.waitForFunction(expected =>
      Boolean(document.fullscreenElement) === expected &&
      Array.from(document.querySelectorAll('[data-fullscreen]')).every(button => button.dataset.active === String(expected)), active);
    await press(hub);
    await state(true);
    assert.equal(await hub.getAttribute('aria-label'), 'Sair da tela cheia');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await press(page.locator('#start'));
    await activeBattle(page);
    await press(page.locator('#pause'));
    assert.equal(await pause.getAttribute('aria-label'), 'Sair da tela cheia');
    const time = await page.locator('#run-time').innerText();
    await press(pause);
    await state(false);
    await press(pause);
    await state(true);
    await page.evaluate(() => document.exitFullscreen());
    await state(false);
    assert.equal(await pause.getAttribute('aria-label'), 'Tela cheia');
    assert.equal(await page.locator('#run-time').innerText(), time);
    await press(page.locator('[data-action="unpause"]'));
    await activeBattle(page);
    await context.close();
  }

  for (const id of ids) {
    const context = await browser.newContext(desktop);
    const page = await context.newPage();
    protect(page);
    await page.goto(root);
    assert.equal(await page.locator('.class-photo img').evaluateAll(images => images.filter(i => i.complete && i.naturalWidth).length), 4);
    if (id === 'guerreiro') await snap(page, 'menu-desktop', true);
    await timeDriver(page);
    await page.locator(`[data-class="${id}"]`).click();
    assert.equal(await page.locator(`[data-class="${id}"]`).getAttribute('aria-pressed'), 'true');
    await page.locator('#start').click();
    await activeBattle(page);
    await page.keyboard.down('Space');
    await page.clock.runFor(132);
    await page.keyboard.up('Space');
    assert.equal(await ready(page, '#attack-action'), 'false', id + ' ataque');
    await page.keyboard.press('q');
    await page.clock.runFor(144);
    assert.equal(await ready(page, '#skill-action'), 'false', id + ' habilidade');
    await page.keyboard.down('ArrowRight');
    await page.keyboard.press('Shift');
    await page.clock.runFor(310);
    await page.keyboard.up('ArrowRight');
    assert.equal(await ready(page, '#dodge-action'), 'false', id + ' esquiva');
    if (id === 'arqueira') {
      await page.keyboard.press('Escape');
      assert.match(await page.locator('#modal-title').textContent(), /Pausa/);
      const pausedTime = await page.locator('#run-time').textContent();
      await page.clock.runFor(1500);
      assert.equal(await page.locator('#run-time').textContent(), pausedTime);
      await page.locator('[data-action="unpause"]').click();
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      assert.match(await page.locator('#modal').innerText(), /saiu da aba/);
      await page.reload();
      await page.locator('#resume').click();
      assert.match(await page.locator('#battle-tip').innerText(), /Checkpoint retomado/);
      await activeBattle(page);
      assert.match(await page.locator('#wave-label').innerText(), /Onda 01/);
      // Disparo mantido até a recompensa; soltar Espaço não pode gastar a escolha.
      await page.keyboard.down('Space');
      for (let i = 0; i < 4 && !await page.locator('.reward-card').count(); i++) await page.clock.runFor(4250);
      await page.keyboard.up('Space');
      assert.equal(await page.locator('.reward-card').count(), 3);
      await snap(page, 'recompensa');
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(saved.phase, 'reward');
      await page.reload();
      await page.locator('#resume').click();
      assert.equal(await page.locator('.reward-card').count(), 3);
      assert.deepEqual(await page.locator('.reward-card').evaluateAll(cards => cards.map(c => c.dataset.upgrade)), saved.options);
      await page.keyboard.press('1');
      await activeBattle(page);
      assert.match(await page.locator('#wave-label').innerText(), /Onda 02/);
      const advanced = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(advanced.wave, 2);
      assert.equal(advanced.phase, 'ready');
      assert.ok(Object.values(advanced.build).includes(1));
      await page.clock.runFor(1250);
      assert.match(await page.locator('#wave-label').innerText(), /Onda 02/);
      assert.equal(await page.locator('#modal').isVisible(), false);
    }
    await context.close();
  }
  const context = await browser.newContext(desktop);
  const page = await context.newPage();
  protect(page);
  await page.goto(root);
  await timeDriver(page);
  await page.locator('#settings').click();
  await page.locator('input[name="volume"]').fill('27');
  await page.locator('input[name="flashes"]').uncheck();
  assert.match(await page.locator('#volume-value').innerText(), /27%/);
  await page.locator('[data-action="close"]').click();
  await forceSave(page, fixtures.vitoria);
  await page.locator('#resume').click();
  assert.match(await page.locator('#modal-title').textContent(), /O Abismo recua/);
  await page.locator('[data-action="infinite"]').click();
  const advanced = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(advanced.wave, 21);
  assert.equal(advanced.classId, fixtures.vitoria.classId);
  assert.deepEqual(advanced.build, fixtures.vitoria.build);
  await activeBattle(page);
  await page.clock.runFor(100);
  assert.match(await page.locator('#mode-label').innerText(), /Run Infinita/i);
  // Morte real no motor, acelerada apenas pelo relógio de teste do navegador.
  await forcedPlay(page, { ...fixtures[20], hp: 1 });
  await page.clock.runFor(8500);
  assert.match(await page.locator('#modal-title').textContent(), /A vigília terminou/);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), null);
  await page.locator('[data-action="retry"]').click();
  await activeBattle(page);
  assert.match(await page.locator('#wave-label').innerText(), /Onda 01/);
  await page.keyboard.press('Escape');
  await page.locator('[data-action="menu"]').click();
  await page.locator('#records').click();
  let rankTable = await page.locator('.ranks-table').innerText();
  assert.match(rankTable, /Arqueira\s+20/);
  await page.locator('[data-action="record-infinito"]').click();
  rankTable = await page.locator('.ranks-table').innerText();
  assert.doesNotMatch(rankTable, /Arqueira\s+20/);
  await page.locator('[data-action="close"]').click();
  await page.evaluate(key => localStorage.setItem(key, '{"build":'), saveKey);
  await page.reload();
  assert.match(await page.locator('#save-notice').innerText(), /Checkpoint inválido/);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), saveKey), null);
  const pref = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), prefsKey);
  assert.equal(pref.volume, .27);
  assert.equal(pref.flashes, false);
  await forceSave(page, fixtures[20]);
  const official = () => page.evaluate(() => Object.entries(localStorage).sort());
  const beforeCustom = await official();
  await page.locator('#custom').click();
  assert.match(await page.locator('#modal-title').innerText(), /Modo Custom/);
  assert.match(await page.locator('#custom-budget').innerText(), /0 \/ 0/);
  assert.equal(await page.locator('[data-custom-rank="fio"]').isDisabled(), true);
  await page.locator('#custom-wave').fill('20');
  assert.match(await page.locator('#custom-budget').innerText(), /0 \/ 19/);
  await page.locator('#custom-wave').fill('21');
  assert.match(await page.locator('#custom-budget').innerText(), /0 \/ 19/);
  await page.locator('#custom-wave').fill('100');
  await page.locator('#custom-class').selectOption('ladina');
  await page.locator('[data-custom-rank="leque"]').selectOption('4');
  await page.locator('[data-custom-rank="fio"]').selectOption('9');
  assert.match(await page.locator('#custom-budget').innerText(), /13 \/ 98/);
  assert.equal(await page.locator('[data-custom-rank="nucleo"]').count(), 0);
  await snap(page, 'modo-custom');
  await page.locator('[data-action="custom-start"]').click();
  await activeBattle(page);
  assert.match(await page.locator('#mode-label').innerText(), /Modo Custom/i);
  assert.match(await page.locator('#wave-label').innerText(), /Onda 100/);
  assert.match(await page.locator('#vital-name').innerText(), /Ladina/);
  await page.keyboard.press('Escape');
  await page.locator('[data-action="menu"]').click();
  await page.locator('#custom').click();
  await page.locator('#custom-wave').fill('2');
  assert.equal(await page.locator('[data-action="custom-start"]').isDisabled(), true);
  await page.locator('#custom-class').selectOption('arqueira');
  assert.equal(await page.locator('[data-custom-rank="leque"]').count(), 0);
  await page.locator('[data-custom-rank="fio"]').selectOption('0');
  await page.locator('[data-custom-rank="vigor"]').selectOption('1');
  assert.equal(await page.locator('[data-custom-rank="fio"]').isDisabled(), true);
  assert.match(await page.locator('#custom-budget').innerText(), /1 \/ 1/);
  await page.locator('[data-action="custom-start"]').click();
  await activeBattle(page);
  assert.equal(await page.locator('#health-text').innerText(), '115 / 115');
  await page.keyboard.down('Space');
  for (let i = 0; i < 7 && !await page.locator('#modal').isVisible(); i++) await page.clock.runFor(4500);
  await page.keyboard.up('Space');
  assert.match(await page.locator('#modal-title').innerText(), /Onda de treino concluída/);
  assert.equal(await page.locator('.reward-card').count(), 0);
  assert.deepEqual(await official(), beforeCustom);
  await page.locator('[data-action="custom-retry"]').click();
  await activeBattle(page);
  assert.match(await page.locator('#wave-label').innerText(), /Onda 02/);
  assert.equal(await page.locator('#health-text').innerText(), '115 / 115');
  assert.deepEqual(await official(), beforeCustom);
  await context.close();

  const mobile = await browser.newContext(phone), touch = await mobile.newPage();
  protect(touch);
  await touch.goto(root);
  await snap(touch, 'menu-celular', true);
  assert.ok(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await timeDriver(touch);
  await touch.locator('#custom').tap();
  await touch.locator('#custom-wave').fill('100');
  assert.match(await touch.locator('#custom-budget').innerText(), /98 escolhas/);
  await touch.locator('#custom-class').selectOption('mago');
  assert.equal(await touch.locator('[data-custom-rank="nucleo"]').count(), 1);
  await snap(touch, 'modo-custom-celular');
  await touch.locator('[data-action="custom-close"]').tap();
  await touch.locator('#start').tap();
  await activeBattle(touch);
  await touch.clock.runFor(130);
  assert.equal(await ready(touch, '#attack-action'), 'false', 'Ataque automático no toque');
  const phoneCdp = await mobile.newCDPSession(touch);
  const stick = touch.locator('#joystick');
  const arena = await touch.locator('#arena').boundingBox();
  assert.equal(await stick.isVisible(), false);
  const dodge = await touch.locator('#dodge-action').boundingBox();
  const anchor = { x: Math.round(arena.x + arena.width * .23), y: Math.round(arena.y + arena.height * .61), id: 1 };
  const move = { ...anchor, x: anchor.x + 38, y: anchor.y + 18 };
  const dash = { x: dodge.x + dodge.width / 2, y: dodge.y + dodge.height / 2, id: 2 };
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [anchor] });
  const initialStick = await stick.boundingBox();
  assert.ok(Math.abs(initialStick.x + initialStick.width / 2 - anchor.x) < 1);
  assert.ok(Math.abs(initialStick.y + initialStick.height / 2 - anchor.y) < 1);
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [move] });
  const offset = await stick.locator('.joystick-knob').evaluate(knob => new DOMMatrixReadOnly(getComputedStyle(knob).transform).m41);
  assert.ok(offset > 15);
  await touch.clock.runFor(145);
  assert.match(await touch.locator('#joystick').getAttribute('class'), /held/);
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [move, dash] });
  await touch.clock.runFor(145);
  assert.equal(await ready(touch, '#dodge-action'), 'false', 'Esquiva com outro dedo no controle');
  assert.match(await touch.locator('#joystick').getAttribute('class'), /held/);
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.doesNotMatch(await stick.getAttribute('class'), /held/);
  assert.equal(await stick.isVisible(), false);
  const secondAnchor = { ...anchor, x: anchor.x + 47, y: anchor.y - 57 };
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [secondAnchor] });
  const secondStick = await stick.boundingBox();
  assert.ok(Math.abs(secondStick.x + secondStick.width / 2 - secondAnchor.x) < 1);
  await phoneCdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.equal(await stick.isVisible(), false);
  await touch.locator('#skill-action').tap();
  await touch.clock.runFor(370);
  assert.equal(await ready(touch, '#skill-action'), 'false');
  await snap(touch, 'arena-celular');
  await mobile.close();

  const offline = await browser.newContext({ ...desktop, offline: true });
  const local = await offline.newPage();
  protect(local);
  const singleFile = await readFile(resolve('dist/vigilia-do-abismo.html'), 'utf8');
  const offlineUrl = new URL('./__autocontido.html', root).href;
  const external = [];
  await local.route('**/*', route => {
    if (route.request().url() === offlineUrl) return route.fulfill({ body: singleFile, contentType: 'text/html' });
    external.push(route.request().url());
    return route.abort();
  });
  await local.goto(offlineUrl);
  assert.equal(await local.locator('.class-photo img').evaluateAll(images => images.filter(i => i.complete && i.naturalWidth).length), 4);
  await local.locator('#start').click();
  await activeBattle(local);
  assert.match(await local.locator('#wave-label').textContent(), /Onda 01/);
  assert.deepEqual(external, []);
  await offline.close();

  for (const [name, profile, throttle] of [['desktop', desktop, 1], ['celular-emulado', phone, 4]]) {
    const benchContext = await browser.newContext(profile);
    const page = await benchContext.newPage();
    protect(page);
    await page.goto(root);
    await forcedPlay(page, fixtures[1003]);
    const cdp = await benchContext.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    const move = async () => {
      for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
        await page.keyboard.down(key);
        await page.keyboard.press('Shift');
        await new Promise(resolve => setTimeout(resolve, 1390));
        await page.keyboard.up(key);
      }
    };
    const [frames] = await Promise.all([page.evaluate(() => new Promise(resolveFrames => {
      const frames = [];
      let start = 0, previous = 0;
      function sample(t) {
        if (!start) start = t;
        if (t - start >= 2000) {
          if (previous) frames.push(t - previous);
          previous = t;
        }
        if (t - start < 11200) requestAnimationFrame(sample);
        else resolveFrames(frames);
      }
      requestAnimationFrame(sample);
    })), move()]);
    assert.ok(frames.length > 0);
    const samples = frames.toSorted((a, b) => a - b);
    metrics[name] = {
      viewport: profile.viewport, dpr: profile.deviceScaleFactor, cpuThrottle: throttle,
      frames: frames.length, fps: Number((frames.length * 1000 / frames.reduce((a, b) => a + b, 0)).toFixed(1)),
      p95ms: Number(samples[Math.floor(samples.length * .95)].toFixed(1)),
      wave: 1003, at: await page.locator('#run-time').innerText(),
      remaining: Number(await page.locator('#remaining').innerText()),
      hp: await page.locator('#health-text').innerText(), modal: await page.locator('#modal').isVisible(),
    };
    assert.equal(metrics[name].modal, false, 'Amostra inteira em combate: ' + JSON.stringify(metrics[name]) + ' ' + await page.locator('#modal').textContent());
    await snap(page, 'estresse-' + name);
    await benchContext.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ chromium: browser.version(), flows: ['quatro classes: ataque, habilidade e esquiva', 'pausa e saída da aba', 'checkpoint durante combate e recompensa', 'campanha → onda 21', 'derrota e reinício', 'recordes por modo', 'save corrompido e preferências', 'joystick dinâmico e toque simultâneo', 'transição automática', 'Modo Custom e isolamento', 'HTML offline'], metrics }, null, 2));
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
