# Gamesimples2D

## Vigília do Abismo

Roguelike de arena em português do Brasil. Enfrente 20 ondas, derrote o Arauto em duas fases e leve sua build aos ciclos da Run Infinita.

## Jogar

Gere a build com `npm run build` e abra `dist/vigilia-do-abismo.html` em um navegador moderno. Para usar a build estática, execute `npm run preview`.

| Ação | PC | Toque |
| --- | --- | --- |
| Mover | WASD ou setas | Toque na arena e arraste a partir do ponto de toque |
| Mirar | Mouse ou mira automática ao jogar com teclado | Mira automática |
| Atacar | Clique esquerdo ou Espaço. Segure para repetir | Ataque automático |
| Habilidade | Q, E ou clique direito | Botão Habilidade |
| Esquivar | Shift | Botão Esquivar, com outro dedo enquanto se move |
| Pausar | Esc | Botão no canto superior direito |
| Escolher melhoria | Clique ou teclas 1 a 3 | Toque em uma carta |

Abra **Configurações** para ajustar volume, tremor, flashes, partículas e mira automática no teclado. Os recordes são locais e agrupados por classe e modo. As melhorias indicam o valor depois da escolha. Escolher uma carta aplica a melhoria, salva o checkpoint e inicia a próxima onda automaticamente.

O jogo registra o checkpoint antes do combate e após a conclusão da onda, inclusive com a recompensa pendente. Ao reabrir durante um combate, use **Retomar onda** para recomeçar a onda salva. A derrota encerra a vigília. Ao mudar de endereço ou navegador, inicia-se um armazenamento local separado. Um checkpoint inválido é descartado com aviso na seleção de classe.

**Tela cheia** está disponível no menu inicial e na pausa, em navegadores com suporte à Fullscreen API. Use o mesmo botão para restaurar a janela.

## Modo Custom

Abra **Modo Custom** no hub, escolha a onda inicial e a classe, e distribua níveis entre as melhorias. Cada nível custa uma escolha. O limite é o número de recompensas anteriores à onda selecionada. Nas ondas 20 e 21 há 19 escolhas. Na onda 100 há 98, pois a vitória da campanha não concede uma carta.

O catálogo reúne as melhorias universais e as da classe escolhida. Selo Guardião e Chama da Aurora seguem as condições de disponibilidade das recompensas temporárias da campanha. O Bálsamo dos Vivos tem efeito imediato, e o treino já começa com vida cheia. Escolher uma onda mais baixa permite rever a build antes de iniciar.

Cada treino dura uma onda. Ao terminar, você pode repetir o mesmo encontro, editar a build ou retornar ao hub. O treino fica separado do checkpoint, das recompensas e dos recordes oficiais.

## Rodar o código

Use Node.js 22.12 ou mais recente. Na raiz do repositório, instale as dependências e inicie o servidor de desenvolvimento.

```sh
npm ci
npm run dev
```

Em outro terminal, rode `npm test` para validar a simulação. `npm run build` gera `dist/index.html` com os recursos locais e `dist/vigilia-do-abismo.html` autocontido. Para testar a interface, mantenha o servidor disponível e rode `VIGILIA_URL=http://localhost:5173/ npm run test:browser`. A suíte usa Chromium e aceita `CHROMIUM=/caminho/do/chromium`. Para guardar capturas da suíte, defina `VIGILIA_CAPTURAS` com uma pasta de destino.

## Adicionar conteúdo

- `src/data.ts` define classes, arquétipos, padrões de ataque, obstáculos e parâmetros de balanceamento. Adicione o identificador de um inimigo em `src/types.ts` e cadastre seus atributos, custo, limite por onda e comportamento. Inclua seu identificador nas composições em `CAMPAIGN`. O gerador infinito lê automaticamente os arquétipos comuns cadastrados. Para introduzir uma mecânica específica, edite `src/enemies.ts` e sua representação em `src/sprites.ts`.
- `src/waves.ts` contém as 20 ondas da campanha e o gerador dos ciclos de cinco ondas. O orçamento desconta custos de elites, chefes e condições. As restrições de composição estão na definição das condições e dos arquétipos.
- `src/rewards.ts` define as melhorias, limites, valores previstos e sinergias. Declare a classe, se houver, e implemente o efeito em `getStats` ou no sistema responsável. Inclua na simulação o registro da descoberta quando os efeitos interagirem.
- `src/sim.ts`, `combat.ts` e `enemies.ts` rodam a 60 passos por segundo. Instancie `Simulation` com um checkpoint e passe uma entrada por passo pelo método `step`. A simulação funciona em Node.js. Entrada, Canvas, áudio e persistência usam módulos próprios.
- Ao mudar a interpretação de um checkpoint, atualize a versão e o leitor em `src/storage.ts`. O gerador deriva sua aleatoriedade da semente e do índice. Mantenha o código visual fora do gerador para preservar a reprodução.

## Balancear campanha e Run Infinita

1. Ajuste a sequência e o limite de inimigos vivos de uma onda em `CAMPAIGN`. Use as ondas 1–5 para ensinar um aviso por vez. Nas ondas 6–14, intercale suporte e elites com composições mais leves. Preserve a onda 19 como preparação para o Arauto.
2. Ajuste os tempos de aviso e recuperação em `ENEMY_ATTACKS` e `BOSSES`. Meça o tempo de reação e a vida que resta após uma esquiva bem-sucedida. Use vida e orçamento para alongar a luta antes de acelerar investidas ou reduzir avisos.
3. Na Run Infinita, ajuste `BALANCE.infinite` em `src/data.ts`. A curva é `1 − exp(−n/k)`, com `n` igual às ondas desde a 21. A base do orçamento vai de 39 até 70, antes do ajuste por tipo de onda. Os fatores de vida e dano vão de 1,70 a 2,83 e de 1,32 a 1,81. Velocidade e cadência têm limites próprios. Os ciclos trazem ondas comuns, uma de elites, uma condição de arena e um guardião.
4. Faça os aumentos da build e dos inimigos em conjunto. Compare tempo para eliminar, vida final e uso de habilidade e esquiva com escolhas diferentes. A cura entre ondas, as essências e as melhorias defensivas têm limites próprios. Teste pelo menos uma build focada em dano e outra em controle, defesa ou mobilidade.
5. Repita `npm test` após mudanças de geração, inclua uma amostra manual nas quatro etapas e confira o relatório `VALIDACAO.md`. Use a mesma semente e compare a fila, o pico de entidades e a janela de dano de cada chefe.

As licenças de Cinzel e Inter acompanham os arquivos de fontes.
