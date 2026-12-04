import { BALANCE, CLASSES_DATA } from './data';
import { clamp, rng, waveSeed } from './math';
import type { Build, ClassId, PlayerStats } from './types';

export type Upgrade = {
  id: string; name: string; icon: string; type: string; text: string; cap: number;
  for?: ClassId; result: (build: Build, stats: PlayerStats) => string;
};
export const level = (b: Build, id: string) => b[id] ?? 0;
const n = (v: number, digits = 0) => v.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits });
const pct = (v: number) => n(v * 100) + '%';
const seconds = (v: number) => n(v, 2) + ' s';
export const UPGRADES: readonly Upgrade[] = [
  { id: 'fio', name: 'Fio da Penumbra', icon: '✦', type: 'Dano', text: 'Aumenta o dano de ataques e habilidades com retornos decrescentes.', cap: 9, result: (_b, s) => pct(s.damage - 1) + ' de dano adicional' },
  { id: 'vigor', name: 'Coração de Pedra', icon: '♥', type: 'Defesa', text: 'Aumenta sua vida máxima e recupera a diferença.', cap: 8, result: (_b, s) => n(s.hp) + ' de vida máxima' },
  { id: 'armadura', name: 'Manto do Ossário', icon: '◇', type: 'Defesa', text: 'Reduz o dano recebido.', cap: 7, result: (_b, s) => pct(s.armor) + ' de redução de dano' },
  { id: 'ritmo', name: 'Ritual Veloz', icon: '⌁', type: 'Dano', text: 'Encurta a recuperação do ataque básico.', cap: 6, result: (_b, s) => seconds(s.attackCd) + ' entre ataques' },
  { id: 'foco', name: 'Foco da Vigília', icon: '✧', type: 'Habilidade', text: 'Sua habilidade ativa recarrega mais rápido.', cap: 6, result: (_b, s) => seconds(s.skillCd) + ' de recarga' },
  { id: 'passos', name: 'Passos nas Cinzas', icon: '≋', type: 'Mobilidade', text: 'Aumenta sua velocidade de movimento.', cap: 5, result: (_b, s) => n(s.speed) + ' de velocidade' },
  { id: 'esquiva', name: 'Fôlego do Véu', icon: '↝', type: 'Mobilidade', text: 'Encurta a recarga da esquiva e estende a invulnerabilidade.', cap: 5, result: (_b, s) => seconds(s.dashCd) + ' de recarga · ' + seconds(s.dodgeTime) + ' de esquiva' },
  { id: 'trama', name: 'Embuscada', icon: '❖', type: 'Condicional', text: 'O primeiro ataque em até um segundo após esquivar causa dano extra.', cap: 4, result: b => '+' + pct(.31 + .16 * level(b, 'trama')) + ' no contra-ataque' },
  { id: 'carrasco', name: 'Juramento do Carrasco', icon: '†', type: 'Condicional', text: 'Causa dano adicional a inimigos abaixo de 30% de vida.', cap: 5, result: b => '+' + pct(.19 * level(b, 'carrasco')) + ' contra alvos feridos' },
  { id: 'ampola', name: 'Âmbar Restaurador', icon: '✚', type: 'Recuperação', text: 'Aumenta a cura de essências e entre ondas.', cap: 5, result: (_b, s) => '+' + pct(s.heal - 1) + ' de cura' },
  { id: 'sangue', name: 'Pacto Rubro', icon: '♢', type: 'Recuperação', text: 'Recupera vida ao eliminar inimigos.', cap: 4, result: (_b, s) => n(s.drain, 1) + ' de vida por eliminação' },
  { id: 'impacto', for: 'guerreiro', name: 'Maré de Ferro', icon: '✷', type: 'Ruptura', text: 'Aumenta a área da Ruptura, seu dano e o tempo de atordoamento.', cap: 5, result: b => '+' + pct(.13 * level(b, 'impacto')) + ' de raio · +' + pct(.18 * level(b, 'impacto')) + ' de dano' },
  { id: 'baluarte', for: 'guerreiro', name: 'Baluarte', icon: '⬙', type: 'Ruptura', text: 'Ruptura concede um escudo temporário que absorve dano.', cap: 4, result: b => n(9 + level(b, 'baluarte') * 10) + ' de escudo por 4 s' },
  { id: 'ceifa', for: 'guerreiro', name: 'Ceifa da Guarda', icon: '╱', type: 'Corte amplo', text: 'Alarga o arco e o alcance do corte. Atingir três alvos reduz a recarga de Ruptura.', cap: 4, result: b => '+' + pct(.10 * level(b, 'ceifa')) + ' de alcance · −0,45 s de recarga ao acertar 3' },
  { id: 'passante', for: 'arqueira', name: 'Ponta Transfixante', icon: '➶', type: 'Disparo rápido', text: 'Flechas comuns atravessam inimigos adicionais.', cap: 4, result: b => n(1 + level(b, 'passante')) + ' alvos por flecha' },
  { id: 'distancia', for: 'arqueira', name: 'Olho do Ermo', icon: '◎', type: 'Disparo rápido', text: 'Flechas causam mais dano após percorrer 240 unidades.', cap: 5, result: b => '+' + pct(.18 * level(b, 'distancia')) + ' a longa distância' },
  { id: 'rajada', for: 'arqueira', name: 'Ecos da Flecha', icon: '↟', type: 'Flecha espectral', text: 'Dispara duas flechas menores aos lados da flecha espectral.', cap: 4, result: b => 'Flechas laterais com ' + pct(.24 + .12 * level(b, 'rajada')) + ' do dano' },
  { id: 'supernova', for: 'mago', name: 'Órbita Expandida', icon: '◉', type: 'Orbe fúnebre', text: 'Aumenta o raio das explosões do orbe.', cap: 5, result: (_b, s) => n(88 * s.area) + ' de raio de explosão' },
  { id: 'ignicao', for: 'mago', name: 'Fogo Residual', icon: '✸', type: 'Orbe fúnebre', text: 'A explosão incendeia inimigos e causa dano ao longo de 2 s.', cap: 5, result: b => '+' + pct(.18 * level(b, 'ignicao')) + ' do dano em queimadura' },
  { id: 'nucleo', for: 'mago', name: 'Núcleo Estelar', icon: '✦', type: 'Poço astral', text: 'Estende a área de atração e aumenta o dano da detonação final.', cap: 5, result: b => '+' + pct(.11 * level(b, 'nucleo')) + ' de área · +' + pct(.17 * level(b, 'nucleo')) + ' de dano' },
  { id: 'leque', for: 'ladina', name: 'Leque Sangrento', icon: '❖', type: 'Três lâminas', text: 'Lança duas adagas extras e amplia o alcance do leque.', cap: 4, result: b => '5 adagas · +' + pct(.12 * level(b, 'leque')) + ' de alcance' },
  { id: 'ferida', for: 'ladina', name: 'Ferida Aberta', icon: '✣', type: 'Três lâminas', text: 'Adagas infligem sangramento ao longo de 2 s.', cap: 5, result: b => '+' + pct(.24 * level(b, 'ferida')) + ' do dano em sangramento' },
  { id: 'sombra', for: 'ladina', name: 'Dança das Sombras', icon: '↝', type: 'Passo sombrio', text: 'Estende a investida. Acertar durante Passo sombrio recupera parte da esquiva.', cap: 5, result: b => '+' + pct(.11 * level(b, 'sombra')) + ' de alcance · −' + seconds(.19 * level(b, 'sombra')) + ' na esquiva' },
  { id: 'balsamo', name: 'Bálsamo dos Vivos', icon: '✚', type: 'Consumível', text: 'Recupere vida imediatamente.', cap: 1, result: (_b, s) => '+' + n(s.hp * .32) + ' de vida, até o máximo' },
  { id: 'selo', name: 'Selo Guardião', icon: '◇', type: 'Próxima onda', text: 'Comece a próxima onda com um escudo persistente.', cap: 1, result: (_b, s) => n(s.hp * .27) + ' de escudo' },
  { id: 'chama', name: 'Chama da Aurora', icon: '✸', type: 'Próxima onda', text: 'Seus ataques e habilidades causam mais dano nos primeiros 14 segundos.', cap: 1, result: () => '+24% de dano por 14 s' },
];
export const UPGRADES_BY_ID = Object.fromEntries(UPGRADES.map(up => [up.id, up])) as Record<string, Upgrade>;
export const TEMPORARY = ['balsamo', 'selo', 'chama'];
export const SYNERGIES: Record<string, string> = {
  muralha: 'Muralha de Ferro · Maré de Ferro e Baluarte reforçaram a Ruptura.',
  caca: 'Caça Distante · Uma flecha transfixante marcou um alvo distante.',
  constelacao: 'Constelação em Chamas · Órbita Expandida espalhou Fogo Residual.',
  sombra: 'Contra-ataque Sombrio · Embuscada potencializou o leque de adagas.',
  duelo: 'Último Ato · Embuscada e Juramento do Carrasco atingiram um alvo ferido.',
};

export function getStats(id: ClassId, b: Build): PlayerStats {
  const c = CLASSES_DATA[id];
  return {
    hp: c.hp + 15 * level(b, 'vigor'), damage: 1 + 1.9 * -Math.expm1(-.19 * level(b, 'fio')),
    speed: c.speed + 15 * level(b, 'passos'), armor: Math.min(.53, c.armor + .054 * level(b, 'armadura')),
    attackCd: .16 + (c.attack.cooldown - .16) * .85 ** level(b, 'ritmo'),
    skillCd: 2.3 + (c.skill.cooldown - 2.3) * .81 ** level(b, 'foco'),
    dashCd: Math.max(.7, BALANCE.dodgeCd * .88 ** level(b, 'esquiva')),
    dodgeTime: Math.min(.32, BALANCE.dodgeTime + .017 * level(b, 'esquiva')),
    range: 1 + .10 * level(b, 'ceifa') + .12 * level(b, 'leque'),
    area: 1 + .16 * level(b, 'supernova'), heal: 1 + .18 * level(b, 'ampola'), drain: 1.15 * level(b, 'sangue'),
  };
}

export function offerRewards(seed: number, wave: number, classId: ClassId, build: Build, hp: number): string[] {
  const random = rng(waveSeed(seed, wave, 167));
  const shuffled = UPGRADES.filter(u => (!u.for || u.for === classId) && level(build, u.id) < u.cap && !TEMPORARY.includes(u.id))
    .map(u => ({ u, priority: random() + Math.min(.15, level(build, u.id) * .045) }))
    .sort((a, b) => b.priority - a.priority).map(({ u }) => u);
  const specific = shuffled.find(u => u.for);
  const support = shuffled.find(u => hp < getStats(classId, build).hp * .6 && (u.type === 'Recuperação' || u.type === 'Defesa'));
  const picks = [specific, support, ...shuffled].filter((u, i, arr): u is Upgrade => !!u && arr.indexOf(u) === i).slice(0, 3);
  return [...picks.map(u => u.id), ...TEMPORARY.filter(id => !build[id])].slice(0, 3);
}

export function chooseUpgrade(build: Build, hp: number, id: string, classId: ClassId): { build: Build; hp: number } {
  const upgrade = UPGRADES_BY_ID[id];
  if (!upgrade || (upgrade.for && upgrade.for !== classId) || level(build, id) >= upgrade.cap) return { build, hp };
  const old = getStats(classId, build);
  if (id === 'balsamo') return { build, hp: clamp(hp + old.hp * .32, 0, old.hp) };
  const next = { ...build, [id]: level(build, id) + 1 };
  const stats = getStats(classId, next);
  return { build: next, hp: clamp(hp + stats.hp - old.hp, 0, stats.hp) };
}
