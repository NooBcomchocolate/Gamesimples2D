# Relatório de alterações de gameplay

## 1. Joystick dinâmico no mobile

O joystick aparece no ponto em que o primeiro dedo toca a arena. O manípulo acompanha o arrasto dentro do raio do controle. Ao levantar o dedo, cancelar o toque ou pausar, o jogo solta o controle e o oculta.

**Validação.** No Chromium com viewport móvel de 390 × 844, conferi o centro do joystick em dois pontos de toque, o deslocamento do manípulo, o ocultamento ao soltar ou cancelar e a esquiva com um segundo dedo enquanto o primeiro ainda movia o personagem. A verificação usou toque emulado.

## 2. Transição automática entre ondas

A carta escolhida é aplicada ao personagem e ao checkpoint. A próxima onda começa em seguida, com um aviso breve na arena. A entrada inicial e a retomada por um checkpoint de combate também abrem a arena diretamente. A campanha ainda apresenta o resultado da vitória e deixa a entrada na Run Infinita a critério do jogador.

**Validação.** No Chromium, concluí a onda 1 no teste automatizado, recarreguei a recompensa pendente e selecionei uma carta. A onda 2 começou com a melhoria aplicada e o checkpoint atualizado. Verifiquei também que soltar Espaço após a conclusão da onda preserva a escolha da carta para o jogador.

## 3. Modo Custom no hub

O Modo Custom permite escolher a onda, qualquer uma das quatro classes e os níveis das melhorias compatíveis. Cada nível consome uma escolha. A onda 100 permite até 98 escolhas acumuladas, com o teto de cada melhoria aplicado separadamente. As ondas 20 e 21 permitem 19 escolhas cada, pois o Arauto encerra a campanha com o resumo da vitória. Os efeitos temporários seguem a disponibilidade das cartas no modo oficial.

O treino começa com vida cheia e dura uma onda. Na saída, você pode repetir o mesmo encontro, editar a build ou voltar ao hub.

**Validação.** Testei a abertura do editor em desktop e mobile emulado e os limites nas ondas 1, 2, 20, 21 e 100. Verifiquei a troca de personagem, o bloqueio de uma build acima do limite, o início na onda 100 com Ladina e a vitória na onda 2 com Arqueira e vida máxima aumentada. Conferi que o treino e a repetição preservaram byte a byte o checkpoint, os recordes e as preferências registradas no navegador. A conclusão do treino abriu o resultado, sem cartas de recompensa.
