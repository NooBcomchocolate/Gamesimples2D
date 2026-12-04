import { fullscreenButton } from './fullscreen';
import { allowedCustomRank, customUpgrades, validCustomWave, type CustomSetup } from './custom';
import { CLASSES_DATA } from './data';
import { MAX_WAVE } from './math';
import { chooseUpgrade, getStats, level, SYNERGIES, TEMPORARY, UPGRADES_BY_ID } from './rewards';
import type { Ranks } from './storage';
import { CLASSES } from './types';
import type { Mode, Preferences, Save, Summary } from './types';

export const fmt = (v: number) => Math.round(v).toLocaleString('pt-BR');
export const timer = (v: number) => {
  const t = Math.max(0, Math.floor(v));
  return Math.floor(t / 60).toString().padStart(2, '0') + ':' + (t % 60).toString().padStart(2, '0');
};
export const numWave = (v: number) => v < 100 ? String(v).padStart(2, '0') : fmt(v);
const head = (label: string, title: string, desc = '') => `
  <div class="dialog-head">
    <p class="eyebrow"><span aria-hidden="true">✦</span> ${label}</p>
    <h2 id="modal-title" tabindex="-1">${title}</h2>
    ${desc ? `<p class="desc">${desc}</p>` : ''}
  </div>`;
const button = (label: string, action: string, style = 'secondary') =>
  `<button class="${style}" data-action="${action}">${label}</button>`;
const actions = (...buttons: string[]) => `<div class="dialog-actions">${buttons.join('')}</div>`;
const panel = (content: string) => `<div class="dialog-pad">${content}</div>`;

const PORTRAITS = ['./arte/classe-0.webp', './arte/classe-1.webp', './arte/classe-2.webp', './arte/classe-3.webp'];

export function classCards(): string {
  return CLASSES.map((id, i) => {
    const c = CLASSES_DATA[id];
    return `<button class="class-card" data-class="${id}" aria-pressed="false" style="--accent:${c.color}">
      <span class="class-photo"><img src="${PORTRAITS[i]}" alt="" /></span>
      <span class="class-role">${c.role}</span><span aria-hidden="true" class="class-check">✓</span>
      <span class="class-body"><span class="class-name"><i aria-hidden="true">${c.icon}</i> ${c.name}</span>
      <span class="class-desc">${c.description}</span><span class="class-stat"><i aria-hidden="true">✧</i> ${c.skill.name}</span></span>
    </button>`;
  }).join('');
}
export function customPanel(setup: CustomSetup): string {
  return panel(head('Treinamento', 'Modo Custom', 'Monte sua build e jogue uma onda de treino, separada da campanha e dos recordes.') + `
    <div class="custom-fields">
      <label>Onda inicial <input id="custom-wave" type="number" inputmode="numeric" min="1" max="${MAX_WAVE}" step="1" value="${validCustomWave(setup.wave) ? setup.wave : ''}" /></label>
      <label>Personagem <select id="custom-class">${CLASSES.map(id =>
        `<option value="${id}" ${id === setup.classId ? 'selected' : ''}>${CLASSES_DATA[id].name}</option>`).join('')}</select></label>
    </div>
    <div class="custom-budget"><strong id="custom-budget" aria-live="polite"></strong><small id="custom-stats"></small></div>
    <div id="custom-upgrades" class="custom-grid"></div>
    <div class="custom-footer"><p id="custom-feedback" class="custom-feedback" role="status"></p>${actions(
      button('Iniciar treino <span aria-hidden="true">→</span>', 'custom-start', 'primary'),
      button('Voltar', 'custom-close', 'text-button')
    )}</div>`);
}

export function customUpgradeCards(setup: CustomSetup): string {
  return customUpgrades(setup.classId).map(u => {
    const current = level(setup.build, u.id), limit = allowedCustomRank(setup, u.id);
    const preview = { ...setup.build, [u.id]: Math.max(1, current) };
    const desc = u.id === 'balsamo' ? 'Cura imediata. A vida começa cheia no treino.'
      : TEMPORARY.includes(u.id) && !limit ? 'Disponível no fim da progressão, após uma onda com recompensa.'
      : (current ? '' : 'Nível 1 · ') + u.result(preview, getStats(setup.classId, preview));
    const ranks = Array.from({length: Math.max(current, limit) + 1}, (_, i) =>
      `<option value="${i}" ${i === current ? 'selected' : ''}>${i}</option>`).join('');
    return `<label class="custom-upgrade" data-ranks="${current}"><span>
      <strong>${u.icon} ${u.name}</strong><small title="${u.text}">${desc} · máx. ${u.cap}</small>
    </span><select data-custom-rank="${u.id}" aria-label="Nível de ${u.name}" ${!limit && !current ? 'disabled' : ''}>${ranks}</select></label>`;
  }).join('');
}

export const customResultPanel = (wave: number, cleared: boolean) => panel(head(
  `Modo Custom · onda ${fmt(wave)}`, cleared ? 'Onda de treino concluída' : 'Treino encerrado'
) + actions(button('Repetir onda', 'custom-retry', 'primary'), button('Editar build', 'custom-edit'), button('Menu principal', 'menu', 'text-button')));

export function rewardsPanel(save: Save, message: string): string {
  const cards = save.options.map((id, i) => {
    const u = UPGRADES_BY_ID[id];
    const preview = chooseUpgrade(save.build, save.hp, id, save.classId);
    return `<button class="reward-card" data-upgrade="${id}">
      <span class="reward-icon" aria-hidden="true">${u.icon}</span><kbd class="reward-key">${i + 1}</kbd>
      <span class="reward-type">${u.type}</span><span class="reward-name">${u.name}</span>
      <span class="reward-desc">${u.text}</span>
      <span class="reward-result">${u.result(preview.build, getStats(save.classId, preview.build))}</span>
    </button>`;
  }).join('');
  return panel(head(`Onda ${fmt(save.wave - 1)} concluída`, 'Escolha uma melhoria', 'Escolha uma carta para começar a próxima onda com a melhoria aplicada.') +
    `<div class="reward-grid">${cards}</div>` +
    (message ? `<p class="resume-message" role="status">${message}</p>` : '') +
    actions(button('Menu principal', 'menu', 'text-button')));
}
function scoreBox(label: string, count: string): string {
  return `<div class="score"><strong>${count}</strong><span>${label}</span></div>`;
}
function buildReport(save: Save): string {
  const upgrades = Object.entries(save.build).map(([id, count]) =>
    `<span class="build-chip">${UPGRADES_BY_ID[id].name}${count > 1 ? ' ×' + count : ''}</span>`).join('');
  const discoveries = save.summary.discoveries.map(id => SYNERGIES[id]).filter(Boolean);
  const cycle = save.summary.bestCycle;
  return (cycle ? `<div class="info-card"><strong>Melhor ciclo</strong> · #${fmt(cycle.index)} em ${timer(cycle.seconds)}, ${fmt(cycle.health * 100)}% de vida restante.</div>` : '') +
    (upgrades ? `<div class="info-card"><strong>Melhorias da build</strong><div class="build-list">${upgrades}</div></div>` : '') +
    (discoveries.length ? `<div class="info-card"><strong>Sinergias descobertas</strong><div class="build-list">${discoveries.map(d => `<span class="build-chip">${d}</span>`).join('')}</div></div>` : '');
}
export function resultPanel(save: Save, s: Summary, victory: boolean): string {
  const finale = victory && save.wave === MAX_WAVE;
  const title = finale ? 'Vigília lendária' : victory ? 'O Abismo recua' : 'A vigília terminou';
  const label = victory ? finale ? 'Limite da Run Infinita' : 'Campanha concluída' : `Derrota · onda ${fmt(save.wave)}`;
  const description = finale ? 'Você alcançou o último índice seguro de ondas.'
    : victory ? 'O Arauto caiu. Você pode levar a mesma classe, os atributos e as melhorias para a onda 21.'
    : `${CLASSES_DATA[save.classId].name} sucumbiu à horda. Veja o resultado desta vigília.`;
  return panel(head(label, title, description) + `<div class="score-grid">
    ${scoreBox('Eliminações', fmt(s.kills))}${scoreBox('Tempo em combate', timer(s.elapsed))}
    ${scoreBox(save.wave > 20 ? 'Ciclos concluídos' : 'Ondas concluídas', fmt(save.wave > 20 ? s.cycles : victory ? 20 : save.wave - 1))}
    </div>` + buildReport(save) +
    actions(
      !victory ? button('Recomeçar', 'retry', 'primary') : finale ? '' : button('Continuar na onda 21 <span aria-hidden="true">→</span>', 'infinite', 'primary'),
      button('Menu principal', 'menu'),
    ));
}
export const pausePanel = (blur: boolean) => panel(head('Em combate', 'Pausa', blur ? 'A vigília foi pausada quando você saiu da aba.' : '') +
  actions(button('Continuar', 'unpause', 'primary'), button('Configurações', 'options'), fullscreenButton, button('Menu principal', 'menu', 'text-button')) + '<p data-fullscreen-status class="fullscreen-status" role="status"></p>');
export const replacePanel = () => panel(head('Nova partida', 'Substituir a vigília?', 'Uma nova vigília substituirá o checkpoint anterior.') +
  actions(button('Começar nova vigília', 'replace', 'primary'), button('Voltar', 'close')));
export function settingsPanel(pref: Preferences): string {
  const toggle = (id: keyof Preferences, label: string, desc: string) => `<label class="setting-row"><span>${label}<span>${desc}</span></span>
    <input type="checkbox" name="${id}" ${pref[id] ? 'checked' : ''} /></label>`;
  return panel(head('Preferências', 'Configurações') + `
    <form id="preferences" class="settings-list">
      <label class="setting-row"><span>Volume</span><input name="volume" type="range" min="0" max="100" value="${Math.round(pref.volume * 100)}" />
      <output id="volume-value">${Math.round(pref.volume * 100)}%</output></label>
      ${toggle('shake', 'Tremor da câmera', 'Movimento em golpes pesados e dano recebido')}
      ${toggle('flashes', 'Flashes', 'Brilho de impacto e vinheta de dano')}
      ${toggle('particles', 'Partículas', 'Faíscas, cinzas e números de dano')}
      ${toggle('autoAim', 'Mira automática no teclado', 'O ataque mira o inimigo mais próximo sem o mouse')}
    </form>` + actions(button('Voltar', 'close', 'primary')));
}
export function recordsPanel(ranks: Ranks, mode: Mode): string {
  const rows = CLASSES.map(id => {
    const r = ranks[mode]?.[id];
    return `<tr><td>${CLASSES_DATA[id].name}</td><td>${r ? fmt(r.wave) + (r.cleared ? '<span class="rank-detail">Concluída</span>' : '') : '—'}</td><td>${r ? fmt(r.kills) : '—'}</td>
      <td>${!r ? '—' : mode === 'campanha' ? timer(r.seconds) : fmt(r.cycles) + (r.bestCycle ? `<span class="rank-detail">#${fmt(r.bestCycle.index)} · ${timer(r.bestCycle.seconds)}</span>` : '')}</td></tr>`;
  }).join('');
  return panel(head('Neste navegador', 'Recordes locais', 'Melhores marcas por classe e modo.') +
    actions(button('Campanha', 'record-campanha', mode === 'campanha' ? 'primary' : 'secondary'), button('Run Infinita', 'record-infinito', mode === 'infinito' ? 'primary' : 'secondary')) +
    `<table class="ranks-table"><thead><tr><th>Classe</th><th>Onda</th><th>Baixas</th><th>${mode === 'campanha' ? 'Tempo' : 'Ciclos'}</th></tr></thead><tbody>${rows}</tbody></table>` +
    actions(button('Voltar', 'close')));
}
