# Validação de Vigília do Abismo

## Jogadas manuais

Joguei com a Arqueira no Chrome do ambiente Cloud. A onda 1 partiu da seleção de classe. Para as outras amostras, carreguei checkpoints gerados pelo próprio motor a partir de uma partida com a semente 2179281326.

| Etapa | Onda | O que foi observado |
| --- | ---: | --- |
| Início | 1 | Mover, atirar, usar Flecha espectral, esquivar e pausar. Concluí a onda e cheguei à primeira melhoria. Segurar Espaço podia escolher uma carta automaticamente. Corrigi o foco e repeti o fluxo. |
| Meio | 12 | Joguei um trecho com Acólito, elite, Vigia e Aríetes. Mirei no suporte e reposicionei para evitar a linha de frente. O círculo verde do rito e a coroa dourada do elite distinguiam suas funções. |
| Fim | 20 | Joguei a primeira fase do Arauto, sofri dano no Eclipse marcado, esquivei da investida e li o cone de Estilhaços. A amostra terminou em derrota. As duas fases e a vitória foram verificadas em simulação. |
| Run Infinita | 24 | Desviei dos dois círculos da Chuva de brasas, concluí a onda e selecionei Foco da Vigília. A preparação da onda 25 mostrou a mesma classe e a melhoria aplicada. |

O confronto manual confirmou a utilidade da pausa entre ataques e dos formatos diferentes de aviso. A simulação inicial mostrou que a Ladina podia encerrar o Arauto em cerca de 11 s. Aumentei a vida base do chefe de 1.690 para 2.560 para dar tempo aos padrões da segunda fase. A composição da onda 19 é mais leve para preservar a preparação. O orçamento da onda com condição da arena reserva espaço para o modificador e restringe os arquétipos que o acompanham. Ajustei as curvas de recarga para cada nível de melhoria produzir efeito.

## Simulação a 60 passos por segundo

O controlador de teste usou movimento, ataques, habilidades e esquivas do motor. Cada classe concluiu as ondas 1–25 com a semente 2179281326. A simulação verificou as duas fases do Arauto, a igualdade da build antes e depois da transição e a conclusão do primeiro ciclo. Os tempos contam somente o combate.

| Classe | Onda 20 | Primeiro ciclo infinito |
| --- | ---: | ---: |
| Guerreiro | 37,8 s | 64,9 s |
| Arqueira | 47,2 s | 55,2 s |
| Mago | 24,9 s | 57,9 s |
| Ladina | 16,2 s | 61,4 s |

Para as ondas altas, usei um Mago com melhorias nos limites e oito segundos iniciais de movimento e esquiva antes de atacar. Verifiquei o orçamento, a ordem e o esgotamento da fila, as incompatibilidades, os limites de inimigos e projéteis, a conclusão e atributos finitos. A tabela mostra picos observados, que podem ocorrer em instantes diferentes.

| Onda | Orçamento | Fila | Inimigos vivos | Projéteis hostis | Avisos hostis ou de suporte | Tempo | Checkpoint |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 70 | 15 | 9 | 4 | 4 | 16,3 s | 516 B |
| 500 | 82 | 15 | 11 | 11 | 5 | 32,0 s | 516 B |
| 1.000 | 82 | 21 | 11 | 3 | 4 | 16,6 s | 514 B |
| 1.003 | 78 | 23 | 12 | 2 | 4 | 14,5 s | 452 B |
| 9.007.199.254.740.991 | 70 | 23 | 12 | 2 | 3 | 14,1 s | 440 B |

As ondas 1.001, 1.002 e 1.004 também passaram. O teste de reprodução aplicou a mesma sequência de entradas a duas simulações e comparou o estado resultante. O teste do índice máximo verificou o encerramento explícito no último inteiro seguro. Um checkpoint inválido, uma onda fora do limite e uma melhoria de nível negativo foram rejeitados.

## Navegador e desempenho

Executei os fluxos na build estática com Chromium 156.0.8078.79.

- Selecionei as quatro classes e conferi ataque, habilidade e esquiva pela entrada normal e pelo HUD. Validei as três cartas, o atalho de recompensa e o retorno ao checkpoint com as mesmas opções.
- Verifiquei pausa e congelamento do cronômetro, o evento de perda de foco, derrota real no motor, reinício, registro por classe e modo, restauração durante combate, volume e save corrompido. A partir de um checkpoint produzido pela vitória simulada, verifiquei o botão de continuar na onda 21 e a igualdade da build na interface.
- No perfil móvel, conferi o ataque automático, os botões e o acionamento da esquiva enquanto outro dedo mantinha o controle de movimento ativo. Inspecionei as capturas de menu, recompensa e combate em desktop e celular.
- Validei o HTML autocontido com a rede isolada e zero requisições externas. A política do Chromium Cloud bloqueou a abertura por `file://`. A suíte carregou o mesmo HTML em uma rota de teste isolada.

Medi `requestAnimationFrame` durante 9,2 s na onda 1.003, após 2 s de aquecimento, com movimento e esquivas. A máquina Cloud tinha 3 vCPUs AMD EPYC 9V74. Os dois perfis usaram o mesmo encontro e as regras de controle de cada dispositivo.

| Perfil | Viewport | CPU emulada | FPS médio | Intervalo p95 |
| --- | --- | --- | ---: | ---: |
| Desktop | 1.440 × 900, DPR 1 | Normal | 60,0 | 16,7 ms |
| Celular emulado | 390 × 844, DPR 2,75 | Limitação de 4× | 58,8 | 16,8 ms |

## Balanceamento a validar com jogadores

- A diferença entre as classes no Arauto, sobretudo a Ladina com adagas concentradas a curta distância e a Arqueira ao manter linha de tiro entre as ruínas.
- A viabilidade de builds que priorizam defesa, controle ou recuperação ao longo de várias sementes. A amostra automatizada usou uma prioridade fixa de melhorias por classe.
- A pressão dos ciclos com builds incompletas e a legibilidade dos avisos em celulares físicos, incluindo Safari no iOS e Chrome no Android.
