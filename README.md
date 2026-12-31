# Nanatoridori celulares

Versão 92.
v82: cartas iniciais desdobrando (prévia
preview-cartas-iniciais-desdobrando aprovada, SEM o som de
cartas batendo — ele não gostou; só o efeito visual): no
começo da partida e de cada nova rodada, as 8 cartas saem
do centro, uma a uma, desdobrando em leque até pousar na
mão (~1,8s). Redesenho no meio continua de onde estava;
reconexão/restauração/snapshot não repetem (só ação ao vivo
sorteio/novaRodada, sala teste e replay dela). Enquanto
desdobra, a mão não aceita gesto e a vez (frase, contorno,
borda e som da vez) só aparece quando pousa; movimento
reduzido sem animação. Como jogar atualizado.
v81: na sala de teste XXX, tocar no botãozinho de cores no
topo troca direto pro próximo usuário, em ciclo (com 2
alterna; com 3–6 avança um por toque e volta ao que
estava), sem o popup "Tela de quem?" — função, ação, frase
e CSS do popup removidos. O toque chama o mesmo
trocarTelaTeste da escolha antiga, então o replay da v80
(o que aquela tela não viu, na ordem, segredos ocultos,
interação travada e aviso da vez só no fim; trocar no meio
cancela e o passo incompleto repete ao voltar) segue
exatamente igual. Isolamento do teste (local, sem
rede/MQTT, sem salvar partida, XXX nunca código real,
"Sala teste"), jogo real, regras e PROTO 2 intactos;
Como jogar não menciona o teste.
v80: replay ao trocar de tela na sala de teste XXX — cada
tela lembra até qual ação já viu e, ao trocar pra ela, as
ações que aconteceram enquanto ela não estava sendo vista
são reproduzidas na perspectiva dela, na ordem, antes de
mostrar a vez/interação: voo do bando que entra e do
superado que sai, recolher/descartar o anterior, bando
voando pro descarte no todos-passaram e cenas de pinguim
(salvar/perder um/dois, com o intervalo do salvou), pelos
mesmos detectores/fila do jogo real. Ação sem voo no jogo
real (passar/comprar, guardar/descartar a comprada, trocar
de cor, nova rodada) mostra o estado intermediário dela
(aguardando decidir, contagem, descarte, mãos novas) numa
pausa curta. "Sua vez"/borda/som e interação só no fim do
replay; trocar de tela no meio cancela (passo incompleto
repete ao voltar) e sair também. Histórico só no teste,
neste aparelho; jogo real, regras e PROTO 2 intactos.
v78: sala de teste secreta — digitar XXX em Entrar numa sala
abre configuração local (2 a 6 jogadores, nomes editáveis,
cores previstas iguais às da mesa) e Começar teste joga neste
aparelho com o motor/regras reais (8 cartas cada, gestos,
animações, intervalo do pinguim salvo), abrindo na tela de
quem começa. Na mesa do teste, botãozinho no topo repartido
nas cores dos usuários (tela atual com anel branco) abre popup
pra trocar de tela, marcando de quem é a vez (tag "vez") e a
tela atual (✓); nome/mão/pinguins/vez/perspectiva e frase das
cenas de pinguim mudam junto, borda/som da vez uma vez por
estado na tela de quem joga. Isolado: sem MQTT/rede (nem
checagem de atualização), sem convite/QR, sem salvar partida
nem tocar na partida salva/nome/cor/sessão reais; XXX nunca é
gerado/adotado/publicado como código real (salva antiga com
XXX fica sem código até a ↻ gerar outro). Nova partida
recomeça direto, sem lobby/código. Sair volta à inicial sem
resíduo e devolve as chaves anti-repetição das animações
reais. Nenhum botão novo na inicial/mesa real e nada no Como
jogar. PROTO 2.
v77: popup Entrar numa sala alinhado no topo (não mais
centrado), respiro fixo de 18px + safe-area, pro teclado
não cobrir código/botões e o popup não pular ao abrir/
fechar o teclado. Teto de altura: menor entre 92% da área
visível e a área visível menos os respiros de topo/base,
com rolagem interna se a área ficar curta. Código de
3 letras, Entrar cinza tocável, Ler QR, Cancelar, nome
obrigatório/pulso, código preservado ao voltar da câmera/
busca, modal único e paleta como na v76; demais modais
seguem centrados. PROTO 2.
v76: Entrar numa sala em popup na frente (prévia
preview-entrar-popup-interativo aprovada) — janela clara
verde-limão semitransparente com o fundo apagado/borrado,
código de 3 letras grande, Entrar rosa (cinza tocável até
completar; incompleto pulsa o campo), Ler QR Code
verde-menta e Cancelar claro; não expande mais na inicial.
Cancelar câmera/busca/resultados e Tentar de novo reabrem o
popup com o código guardado; mesmo modal único, sem empilhar
véus. Sem nome segue cinza + frase + brilho, agora com pulso
dourado no campo do nome. Como mexer ganhou o passo.
PROTO 2.
v75: reconexão automática ao retornar (regra permanente) —
minimizar, bloquear a tela, trocar de aba, perder a conexão,
voltar do bfcache ou recarregar/reabrir a mesma aba restabelece
sozinho: kick de reconexão MQTT já (forçando se ficou escondido
>15s/offline, socket meio-aberto), presença + quem-está-aí +
snapshot oficial (seq maior; mesmo seq divergente converge por
desempate determinístico, sem ping-pong/duplicar), retry curto
enquanto instável, persistir ao esconder e redesenhar do estado
atual. Recarregar no meio retoma a partida salva sozinho (marca
de sessão; sair/voltar/criar/entrar apaga, abrir de propósito
segue no início; convite novo manda). Fila única de animações e
intervalo do salvou v73 intactos: cena em andamento não reinicia
nem encerra na mão. Como mexer ganhou "Saiu e voltou". PROTO 2.
v74: tela Ler QR Code na paleta do jogo, no padrão das
outras janelas (convite/placar/Saindo) — janela clara
verde-limão semitransparente com a tela desfocada atrás,
texto azul-marinho, câmera emoldurada com altura limitada
à área visível (Cancelar cabe sem rolar) e botão em bolha
verde-menta; câmera indisponível/não liberada na mesma
janela e Cancelar/Voltar fecham e voltam ao início.
PROTO 2.
v73: com 3 ou mais pessoas e a rodada seguindo, a animação
de salvou o pinguim é um intervalo sozinha — desde a
detecção (ainda durante o voo da jogada que zerou a mão)
ninguém joga, passa, recolhe/descarta nem seleciona/arrasta
cartas, voo de ação posterior espera atrás da cena e o
aviso da vez (contorno, borda, som e “Sua vez”) só vem
depois; terminou a animação, o jogo continua pros demais.
Em 2 pessoas ou com a rodada acabando, sequência de antes.
Como mexer atualizado. PROTO 2.
v72: teclado Android não finge paisagem, igual ao Pipoca
v75 — aviso de virar pela orientação real do aparelho; sem
ela, digitando/teclado aberto nunca conta como deitado.
Paisagem de verdade segue bloqueando celular, iPad e
tablet. PROTO 2.
v71: letra de “Vez de NOME” 10% maior
(18 para 19,8 na escala do celular); “Sua vez”
no mesmo tamanho. PROTO 2.
v70: topo das letras do código da sala no convite com
contorno completo e respiro, sem corte. PROTO 2.
v69: amarelo e laranja opção D da prévia
preview-amarelo-laranja — amarelo bem claro #f9e04b e
laranja forte #ef6c00, bem diferentes no círculo, no nome,
na contagem e nos pinguins (filtros reajustados). PROTO 2.
v68: triângulo atrás do nome removido da tela principal;
círculo da cor bem menor mantido. PROTO 2.
v66: só a tela Saindo na paleta do jogo (prévia
preview-paleta-restante) — janela clara verde-limão
semitransparente com a mesa desfocada atrás e texto
azul-marinho; as outras telas da prévia ficam intactas.
PROTO 2.
v65: placar na mesma paleta do convite — janela clara
verde-limão semitransparente com a mesa desfocada atrás,
texto azul-marinho, linhas de quem joga em bolha clara com
nomes em cor escura e Fechar discreto; sai o azul-petróleo.
PROTO 2.
v64: convite para a sala na paleta do jogo (prévia
preview-convite-paleta aprovada) — janela clara verde-limão
semitransparente com a mesa desfocada atrás, texto
azul-marinho, código no amarelo do logo, chips de quem
entrou em bolha clara com nomes em cor escura, Mostrar QR
Code em bolha verde-menta e Fechar discreto; sai o
azul-petróleo. PROTO 2.
v63: fundo branco dentro do D e dos dois O do logo removido
(transparente, mostrando a árvore atrás); mesma arte
776x245, sem nenhuma outra alteração nem distorção — só o
alfa dos três vazados, com contornos e aves preservados.
PROTO 2.
v62: rótulo do bando só com o nome do dono — removido o
NdeN (quantidade e número já estão evidentes nas cartas);
meu bando continua sem meu nome. Como mexer atualizado.
PROTO 2.
v61: borda da vez nas bordas reais da tela — inset:0 sem
safe-area (o vídeo mostrou topo/base parando na área segura,
laterais certas). PROTO 2.
v60: frase de vitória — “Todos os outros vencem juntos!”
na animação e na janela Nova partida; em 2 jogadores,
“NOME venceu!” com o nome na cor da pessoa. Como mexer
atualizado. PROTO 2.
v59: fim de partida — a tela do código da sala só surge depois
que as animações dos pinguins terminam neste aparelho, mesmo se
outra pessoa tocar Nova partida enquanto a fila ainda roda aqui
(a mesa do fim fica segurada localmente; o convite/código também
não abre nem fica aberto durante a fila). Como mexer atualizado.
PROTO 2.
v58: borda piscando e som da minha vez como Sea Salt/Pipoca.
Causa de não acontecer: a borda da v54 era absoluta dentro da
mesa e .tela.mesa>*{position:relative} vencia a especificidade,
virando item flexível sem altura; e o som nem existia. Agora a
borda dourada é nó fixo fora do #app (área segura, pisca duas
vezes) e toca o som de dois toques subindo (880→1318,5 Hz) com
vibração curta, destravando o áudio no primeiro toque. Se
cartas/pinguins ainda animam, o aviso espera a fila terminar,
junto com o “Sua vez”. Como mexer atualizado. PROTO 2.
v57: frase da animação “Os demais jogadores venceram!”/
“Você venceu junto com os demais!” em azul céu #1976c9
(opção B); a v55 tinha pintado só a frase da janela
Nova partida, por isso a da animação seguia dourada escura.
PROTO 2.
v56: “Sua vez”/“Vez de NOME” fica escondido durante qualquer
animação/fila de pinguins e só aparece quando ela termina
(a linha mantém a altura, sem pulo de layout). Como mexer
atualizado. PROTO 2.
v55: frase “Todos os outros vencem juntos!” em azul céu
#1976c9 (opção B da prévia preview-cor-frase-vencem
aprovada). PROTO 2.
v54: removido o ícone de festa de todos os lugares do jogo
(fim de partida e mão vazia; não usar esse tipo de ícone).
Animações pendentes das prévias: oponente recolhendo o
anterior — as cartas saem da mesa voltando pra esquerda, uma
a uma, na fila única e sem espera morta; contorno da vez como
nos outros jogos — ao chegar a vez de alguém, o contorno
dourado da tela dessa pessoa brilha duas vezes e apaga, e nas
outras telas só a contagem de quem joga acende duas vezes
(snapshot/redesenho não disparam, movimento reduzido suave).
Como mexer atualizado. PROTO 2.
v53: fluidez das animações (vídeo do Alexandre) — fila única
de cartas (uma ação termina antes da próxima, sem clone
removido no meio), sem esperas mortas (bando do oponente
entra já no primeiro quadro e o superado se move junto;
descarte começa na hora), clone preserva largura/rotação do
leque/inclinação e troca com a carta real no fim do voo
(deslize de correção se a geometria mudou), pilha oculta
também no todos-passaram, redesenho não reinicia a comprada.
Pinguins em fila única: salvar/perder um/dois um por vez,
depois do voo das cartas, todos acima do bando (23%);
nova rodada só depois da fila. PROTO 2.
v52: animações do oponente (prévias preview-bando-adversario +
preview-oponente-descarta-anterior aprovadas) — quando outro
jogador joga, o bando dele surge da esquerda e para no meio
(900ms, atraso 320ms); o superado vai pra direita/acima,
menor, e fica visível enquanto ele decide (só o meu anterior
é arrastável). Se ele descartar o anterior, as cartas voam
uma a uma pra pilha (720ms, 170ms entre cartas) e a pilha só
aparece ao pousar. Só na transição real: snapshot/restaurada
não disparam, minhas ações não animam, redesenho não duplica
(clones fora do #app, reais ocultos até pousar) e movimento
reduzido não voa. Como mexer atualizado. PROTO 2.
v51: a janela de Nova partida só aparece depois que as
animações dos pinguins terminam (salvar, perder um/dois e a
perda na fila atrás do salvar; partida restaurada já no fim
mostra na hora). Na decisão do bando anterior, se nada for
feito a borda das cartas pisca aos 2s e de novo aos 10s;
depois disso não pisca mais. Como mexer atualizado. PROTO 2.
v50: ações imediatas ao soltar — removido o tempo provisório
de 1 segundo de jogar bando, recolher/descartar o anterior e
guardar/descartar a comprada (comprar/passar já era imediato);
sem desfazer arrastando de volta. Animação de salvar o pinguim
sempre com um pinguim só, no espaço vago acima do bando
(top 23% da prévia aprovada), e no topo só o da direita gira.
Como mexer atualizado. PROTO 2.
v49: conferida a nova rodada depois de perder um pinguim —
ela já redistribuía como um início novo (baralho de 63
embaralhado, 8 cartas cada, mesa/descarte/pendência limpos,
pinguins preservados, quem perdeu abre, automática depois
da animação e em partida restaurada). Erro corrigido: o
evento da nova rodada gravava quem abre como null, porque
o perdedor era lido depois de a redistribuição limpá-lo;
estado restaurado sem o perdedor agora o recupera do
evento de fim de rodada e nunca trava sem abridor. PROTO 2.
v48: janela de Nova partida menor, semitransparente e no
meio da tela, com a mesa desfocada atrás e texto legível;
“Vez de NOME” e a ave 50% maiores que na v47 (“Sua vez”
igual); bando já selecionado arrasta inteiro segurando em
qualquer carta dele, sem encolher a seleção; ações
provisórias valem depois de 1 segundo invisível. PROTO 2.
v47: “Sua vez”, “Vez de NOME” e as aves reduzidos em 25%
em relação à v46 (117 na escala do celular; esperando 12px
na mesma escala), mantendo posições relativas e
proporcionalidade no iPad. Só a palavra “SUA VEZ” pisca; a
ave continua parada. PROTO 2.
v46: “Sua vez” e “Vez de NOME” reduzidos pra fonte bem menor
acordada (156 na escala do celular, como a v43; esperando
16px na mesma escala), com as aves nas mesmas posições
relativas da v45 e proporcionais no iPad. Só a palavra
“SUA VEZ” pisca; a ave continua parada. PROTO 2.
v45: ave do logo por usuário (prévia
preview-passaros-sua-vez-6 aprovada, imagens do Alexandre):
periquito, pavão, tucano, corujas e cartola em cima do Z;
flamingo e águia na lateral do Z. Sorteio aleatório sem
repetir enquanto houver ave livre; com mais pessoas que as
7 aves, repete a menos usada. Na minha vez só a palavra
“SUA VEZ” pisca (1,3s) e a ave fica parada; esperando, a ave
fica na linha da escrita, colada ao nome, pés do pavão na
linha e tucano no tamanho da prévia. PROTO 2.
v44: pavão com uma cabeça só — a arte da v42 tinha inventado
uma segunda cabeça; restaurada a arte original exatamente
como era, só com respiro transparente em volta (776x245),
sem redesenhar nada. PROTO 2.
v43: “Sua vez” e “Vez de NOME” na letra do logo, na versão
bem menor da prévia aprovada (156x40 na escala do celular,
proporcional no iPad): letras altas e estreitas, degradê
amarelo, contorno azul e folhinha. A minha pisca com brilho
dourado; a do outro fica parada no mesmo tamanho. PROTO 2.
v42: cabeça do pavão da arte inteira — arte regenerada da
original enviada (cabeça restaurada, respiro transparente
em volta, 1016x329), faixa do topo atrás do menu e título
sem corte; nenhum pássaro cortado no menu/inicial. PROTO 2.
v41: removido o bloco verde escuro da Rodada — fica só o
texto “Rodada N” abaixo do menu, em azul-marinho com halo
claro pra continuar legível sobre o fade e a árvore, sem
fundo, borda nem sombra. PROTO 2.
v40: topo do menu em fade (prévia preview-topo-fade
aprovada) — barra de status e menu são um fundo só, sem
emenda marcando onde o menu começa: a faixa do topo usa o
mesmo degradê do menu (véu verde sobre o degradê
horizontal da paleta do verso), o menu perdeu o fundo
sólido e a sombra, e a parte de baixo some em fade pra
árvore da mesa. Degradê parado pra faixa e menu sempre
combinarem; iPhone/iPad proporcionais. PROTO 2.
v39: jogar bando, recolher/descartar o anterior e guardar/
descartar a carta comprada só valem 2 segundos depois de
soltar as cartas, sem contagem na tela. Nesse tempo a ação
fica provisória só na tela de quem fez — oponentes só veem
depois — e arrastar as cartas de volta desfaz ou muda o
destino, reiniciando os 2 segundos. Comprar/passar tocando
no baralho continua valendo na hora, inclusive o bando voar
pro descarte quando todos passam; só o destino da comprada
espera. PROTO 2.
v38: no topo da mesa, a quantidade de cartas mostrada é só a
dos oponentes — a do próprio usuário não aparece. As
cartinhas em leque, borda/número na cor de cada oponente e
tocar pra ver só o nome continuam iguais; sem oponente, a
faixa nem é renderizada (sem espaço estranho). Como mexer
atualizado. PROTO 2.
v37: bando voa pro descarte (prévia preview-comprar-descarte
aprovada) — quando todos passam (no último passe; com 2
jogadores, o passe do único oponente), as cartas do bando da
mesa voam até a pilha do descarte em todas as telas ao mesmo
tempo, uma atrás da outra com arco, encolhendo até o tamanho
da pilha e pousando sobre ela; a carta comprada de quem passou
por último flutua sobre a mão como antes e quem jogou o bando
abre de novo. Passe que não é o último não descarta bando
nenhum. Clones fora do #app, sem bloquear o toque; snapshot/
restaurada não dispara; movimento reduzido sem voo. PROTO 2.
v36: iPad/tablet só em retrato (prévia aprovada) — em paisagem
aparece "Vire o iPad de volta / Pra jogar, deixe o iPad em pé"
(celular/tablet nomeados do mesmo jeito; iPadOS que se apresenta
como Macintosh é reconhecido pelos pontos de toque) e o jogo fica
bloqueado até voltar ao retrato; manifest em portrait. Laterais
corrigidas: a coluna antiga parava em 680px numa tela de 820px e
deixava faixas claras dos lados com o menu contido; agora fundo e
menu vão de ponta a ponta, respiro lateral/arte/botões/dentinho
proporcionais à largura, inicial e sala em coluna proporcional
centrada sobre o fundo inteiro. Geometria da mesa usa a largura
nova (iPad 820 -> 770 úteis), mão/bandos cabem e o descarte
continua afastado. PROTO 2.
v35: nova rodada automática — sem a tela/botão "Nova rodada":
a animação de perder um pinguim roda para todos e, ao terminar,
a próxima rodada começa sozinha (quem perdeu abre; todos os
aparelhos agendam e tentam o nextRound em silêncio, o primeiro
vale; partida restaurada em roundEnd também começa sozinha).
Quem não perdeu: só o pinguim da direita do topo gira uma vez
no eixo vertical (esquerda parado; com 1, ele gira). Descarte
no iPad afastado do bando: sobe pra faixa livre, um pouco menor
(46px de escala), e a geometria dos bandos reserva a coluna
dele no tablet — respiro visível, nunca encosta (1–9 cartas,
com/sem superado, iPad em pé/deitado/split). Fim de partida
mantém a tela com Nova partida. PROTO 2.
v34: faixa do topo no iOS instalado — theme-color/manifest
não pintam a barra de status e black-translucent foi
depreciado (v33 não resolveu no aparelho); agora há
#faixa-topo no HTML inicial, fixa, opaca, largura total e
12px, na cor do topo da tela atual (#e9f0b6 inicial,
#90cc98 com menu superior), visível só no app instalado
(display-mode standalone/fullscreen/minimal-ui ou
navigator.standalone), que é de onde o iOS tira a cor da
barra. Status-bar virou default; animações paradas ficam
visibility:hidden pra não virarem a fonte da cor. Se o
atalho tiver sido criado com black-translucent, o iOS pode
guardar o estilo antigo até recriar o atalho.
v33: tela fixa igual ao Pipoca v70 — a página ocupa exatamente
a área visível real (visualViewport/--altura-visivel, reserva
100dvh) e nenhuma tela (inicial, convite, sala, mesa) desce,
rola ou quica ao arrastar pra cima/baixo, inclusive sobre
botões e campos; só rolam por dentro Como jogar, janelas e a
lista de quem já entrou, com overscroll contido. Inicial
expandida (código+QR, com ou sem partida salva) compacta e a
arte encolhe primeiro pra caber sem rolar; com o teclado
aberto compacta mais (arte menor, atalhos/rodapé somem) sem
cortar campo/botões e sem redesenhar o campo focado. Faixa do
topo emendada: status-bar black-translucent, theme-color e
manifest no verde do topo da inicial (#e9f0b6), html no fundo
da tela atual e safe-area no topo da tela/menu.
v32: menu do logo semitransparente como no Pipoca (prévia
aprovada): janela clara translúcida com desfoque, botões
também translúcidos e véu mais leve — a mesa aparece atrás.
v31: animação de perder os dois pinguins (prévia aprovada),
diferente da de perder um, em duas fases (~5,2s) no meio da
tela de todos, na frente, sem bloco/fundo e sem bloquear o
toque: fase 1 o último pinguim de quem perdeu, na cor dele,
balança, afunda e some soltando peninhas ("Você perdeu os
dois pinguins" na tela dele, nome na cor + "perdeu os dois
pinguins" nas outras; o pinguim do topo dele some até zerar);
fase 2 entram pulando os pinguins dos demais, cada um na sua
cor e na quantidade que restou, confetes caindo e frase
dourada ("Os demais jogadores venceram!" / "Você venceu junto
com os demais!", topo de quem venceu dá pulinhos). Uma vez só
na transição real de fim de partida, salva primeiro se
acontecer junto; movimento reduzido respeitado.
v30: menu do logo igual ao Pipoca (prévia aprovada): tocar na
arte abre janela clara da copa — título, pinguins do jogo na
cor do usuário (quantos tiver), bolinhas pra trocar de cor
(pinguins mudam junto), Como jogar, Ver o vídeo, Sair da sala
e Fechar; Como jogar saiu do topo. Como mexer ganhou o passo
"Menu do jogo".
v29: cor de jogador marrom trocada por cinza claro #9aa3ad
(pinguim em grayscale claro; nome/contagem na variante
escurecida #4d5257 pra ler sobre a árvore clara; marrom,
preto e cinza antigos migram pra cinza claro).
v28: ícone de fundo verde da prévia aprovada (verde-claro do
verso oficial #dee9a3 → #aed79e; favicon 64, apple-touch 180,
manifest 192/512, icon.svg e tema/fundo do manifest verdes;
fonte em assets-src/icone-verde.jpg — atalho antigo na tela
inicial pode manter o ícone velho, recriar resolve) + vídeo
Como jogar remontado: na cena "Sua mão e o bando" saiu o
retângulo em volta e os três 4 ganham a borda vermelha de
selecionada do jogo e sobem (conferido no quadro dos 27s);
mesma narração/capítulos, 1min51s, 8 partes reembutidas.
v26: vídeo Como jogar embutido (1min51s, voz 8, 9 capítulos,
setas laterais trocam de capítulo, dois toques ±10s, centro
pausa/toca; 8 partes video-parte-1..8.js baixadas sob demanda
com "Preparando o vídeo… X%") + aviso virar celular na paleta
do verso com celular desenhado girando (na época celular deitado bloqueava;
v36 bloqueia iPad/tablet também). Botões da tela principal menos largos
e regras de pontos removidas (tela e função) vieram na v25.
v25: botões da tela principal na opção C aprovada (bolhas da
copa: pílula com brilho, tons claros, texto azul-marinho;
Continuar azul claro, Criar verde copa, Entrar rosa claro,
QR teal claro, cinza sem nome) e Como jogar dinâmico no
padrão Pipoca/Sea Salt — janela clara na árvore, abas e
Entendi em bolha, Regras e Como mexer em passos com painel
de desenho grande (cartas reais em leque, setas, pinguins,
dedo deslizando animado), título + tópicos curtos; empilha
no celular, proporcional no iPad, movimento reduzido respeitado.
v24: animação de perder pinguim no meio da tela de todo mundo,
na frente, sem bloco/fundo e sem bloquear o toque; na minha
tela sem meu nome ("Você perdeu um pinguim"), o pinguim da
direita do topo desaparecendo aos poucos durante a cena.
Uma vez só por perda, redesenho não reinicia.
v23: cor de usuário preta trocada por marrom (preto/cinza antigos
migram pra marrom) e "Sua vez" piscando em verde.
v22: cor de usuário legível sobre a árvore clara (amarelo/verde/
roxo/azul mais fundos, nome na mesa na variante escurecida,
pinguim com sombra de silhueta) e toast que sai sozinho
(animação CSS + timer, toque dispensa, acima da mão);
"Partida restaurada." curto, 3s. Quantidade de cartas no topo
nas cartinhas em leque do Sea Salt, menores e sutis: sem
bolinha, borda e número na cor da pessoa, miolo em degradê
bem leve dessa cor; tocar mostra só o nome dela, sem bloco,
por 2,6s.
v21: fundo da mesa = imagem da árvore enviada pelo Alexandre,
levemente embaçada (blur 3px, cover centro 38%, bordas ampliadas
pra não vazar), textos da mesa em azul-marinho sobre o fundo
claro; imagem embutida em cards-data (fundo, 720px WebP) e fonte
em assets-src/fundo-arvore.webp.
v20: menu superior estilo Pipoca na paleta do verso oficial
(lima/verde/teal/azul, degradê animado) com a arte do Alexandre
no lugar do nome — flexível, encolhe antes dos botões pra nunca
sobrepor, proporcional iPhone/iPad (--esc); Rodada em dentinho
pendurado abaixo do menu igual Pipoca; tela inicial (e convite)
no conceito da árvore do verso — copa em bolhas, castelinhos,
tronco atrás dos botões, arte substituindo a letra, sem o
pinguim único do topo (ficam os dois ao lado do nome), botões
nas cores do verso (Continuar azul pavão, Criar verde árvore,
Entrar rosa flamingo, QR teal). Arte transparente regenerada
do original: fundo branco removido inclusive dentro das letras
O e D (contadores), detalhe do bico dentro do O mantido;
embutida em cards-data.js (arte), fonte em assets-src/arte-menu.webp.
Bolinha de conexão do menu com id corrigido (status-bolinha).
v19: paridade iPad x iPhone — escala proporcional à tela
(iPhone 365x852 = 1; iPad em pé ~1,79, deitado ~1,32, split
~1,31) aplicada a mão, bando/superado, pilhas, pinguins,
rótulos, comprada, descarte em leque, início/lobby/modal/QR;
cartas maiores aproveitando a tela, sem estourar. Auditoria:
tetos fixos de 64/84px e ramo tablet inalcançável removidos;
resize/girar redesenha todas as telas e o descarte aberto
(visualViewport, split view); início não corta deitado;
sem menu de toque longo no iPad.
v18: prévias aprovadas — bando superado à direita e um pouco
acima, com boa parte visível (só um pedacinho do canto inferior
esquerdo tampado pelo bando novo); minha carta jogada um
pouquinho inclinada pra esquerda; deslizar o dedo nas cartas
iguais da mão seleciona mesmo fora da minha vez (arrastar pra
cima só joga na minha vez); meu bando na mesa sem meu nome no
rótulo (oponente mantém o nome).
v17: prévias aprovadas — bando em leque adequado à tela sem
sobrepor o anterior (lado a lado, anterior inclinado à direita,
rótulo sobre o bando atual); descartar pelo movimento em direção
ao descarte (cima e direita, sem acertar a posição); antes do
primeiro descarte, borda e escrita 'descarte' sutis piscam uma
vez 2s depois de superar, só naquele momento; mão em leque
cabendo em iPhone/iPad/Android/tablet (carta encolhe e leque
fecha conforme a quantidade, nenhuma fora da tela, recalcula
ao girar/redimensionar); descarte inclinado leve pra direita e
baralho inclinado leve pra esquerda.
v16: descarte na região superior da tela (longe da mão, pra não
confundir arrastar pra descartar com recolher pra mão; alvo do
1º descarte também em cima, descarte tem prioridade sobre a
marca de inserção); deslizar o dedo sobre cartas iguais e juntas
seleciona o bando e arrastar todas pra cima joga.
v15: bando sempre no centro da mesa (meu ou do oponente), rótulo
centralizado acima do bando; sem botão Descartar — tudo gestos
(arrastar anterior/comprada pro descarte ou pra posição na mão).
v14: prévias aprovadas — rótulo 2de6 menor acima do topo do bando;
sem PASSAR/JOGAR (passar = tocar no baralho, carta comprada flutua
acima da mão e arrasta pra posição/descarte; jogar só arrastando);
pinguins no topo acima do Sua vez, desenho do ícone tingido na cor
do nome (também junto do nome no início e no Placar, com 'perdeu 1');
baralho pisca 3x a cada 30s quando pode comprar; sem descrições
óbvias; descarte só aparece após o primeiro descarte.
v13: tocar no descarte abre as cartas em leque à frente com a
mesma animação das cartas de fora da Panela no Pipoca (fundo
apagado, nascem pequenas embaixo no centro scale .52 e abrem
.48s cubic-bezier(.22,1.15,.36,1), atraso 45ms por carta;
descarte grande em fileiras de até 8). Tocar fecha.
v12: prévias aprovadas implementadas — arrastar bando selecionado
pra mesa joga (JOGAR continua), bando anterior em exibição atrás
inclinado pra direita com pontinha tampada, recolher arrastando
ele pra posição na mão (marca dourada) ou botão Descartar, rótulo
2de6 com "de" pequenininho embaixo, bando da mesa em leque como
no Pipoca e mão em leque também arrastando. Verso do baralho =
imagem oficial enviada pelo Alexandre, exata, em alta resolução
(570x890 WebP q92, nitidez/cor leves, object-fit cover sem
distorcer).
v11: removido o quadrado grande da área de jogo (feltro/moldura/
sombra) e o texto "Área de jogo vazia — abra com qualquer bando";
centro da mesa limpo, só o bando no meio (rótulo acima, baralho/
descarte discretos nas laterais).
v10: sem modo duelo/cartas da frente (Alexandre nunca jogou assim
e não quer) — 2 jogadores na regra básica: 8 cartas cada, baralho
de compras (47), passar compra e insere onde quiser ou descarta;
o único oponente passando descarta o bando e o dono abre de novo.
Topo da mesa sem nomes/pinguins: só bolinha da cor + contagem de
cartas discreta; Placar mostra status de cada pessoa
(pinguins e cartas). Como jogar
atualizado (2 a 6, 8 cartas). PROTO 2 (versão antiga na sala é
avisada a recarregar). Partida salva da v9 com cartas da frente:
elas voltam ao baralho na migração, nenhuma some.
v9: mão não selecionava — tocarCarta mexia em cópia local `sel`
(`sel=[i]`) sem guardar em `ui.selecionadas`; primeira seleção se
perdia e JOGAR nunca acendia. Corrigido `ui.selecionadas=sel`
antes de renderizar. Provado em jsdom com a mão da foto do
Alexandre: trio de 4 adjacente seleciona, frente de 4 reforça,
JOGAR acende e joga 4×4.
v8: repaginada integral da prévia aprovada — mesa feltro verde-azulado
com moldura dourada, rótulo do bando acima das cartas, baralho/descarte
nas laterais, verso novo (pinguim atual do jogo, moldura dourada, sete
pontinhos), prateleira "Suas cartas da frente" explicada com dica
dourada pra reforçar, mão em leque como no Pipoca (selecionada sobe com
borda vermelha), PASSAR A VEZ/JOGAR sempre visíveis (desabilitados
esperando), tela fixa sem rolagem/bounce em qualquer celular/iPad/
tablet (só Como jogar, janelas e lista rolam por dentro). Conferido
contra o checklist Sea Salt/Pipoca (criar sala, seq, auto-update,
nome obrigatório, portrait, Como jogar/mexer atualizado).
v6: criar sala alinhado ao Sea Salt/Pipoca após análise comparada —
state.seq faltava (toda ação replicada virava NaN e ninguém aplicava:
o convidado entrava só na própria tela), presenceMap tratava presença
{last,offline} como número (todo mundo "desconectado", Começar sempre
cinza), onPeerChange não chamava decidirEntrada (convidado nunca
entrava de fato), persistGame sem joined/broker/código/ts/nome,
sair sem avisar a sala nem limpar o código retido. Também: criar com
guarda de toque duplo, "Criando a sala…" e falha avisada; Começar
disabled até poder; aviso de nome visível. Fluxo completo provado em
jsdom com dois aparelhos no mesmo barramento MQTT (criar → código →
convidado entra → sair/reentrar → Começar duelo nos dois).
v5: auto-update igual Sea Salt/Pipoca — abrir/voltar para a tela
(1x/min)/voltar ao início fora da partida recarrega a versão nova
(preserva #entrar=, anti-loop); no meio da partida só avisa uma
vez. Rodapé "Nanatoridori celulares · versão N" no início, no
convite e na sala de espera. Quem está na v4 precisa recarregar
uma vez para pegar a v5; da v5 em diante atualiza sozinho.
v4: criar sala com nome morria em limparHashConvite/requestWakeLock
chamadas mas nunca definidas (nada acontecia); definidas, e
doAction da interface chamava peer.localAction inexistente — agora
peer.doAction. Fluxo nome+criar reproduzido em DOM (jsdom) antes/depois. Mesmo esquema Sea Salt/Pipoca:
código de 3 letras ou QR Code, nome + cor (8 cores), estado replicado
peer-to-peer com mensagens AES-GCM por MQTT público, partida salva,
celular/iPad/tablet em pé (paisagem bloqueia com aviso), Como jogar / Como mexer na tela.

Regras (folheto MeepleBR, sem o duelo por decisão do Alexandre):
2–6 jogadores, 8 cartas cada também com 2, baralho de compras;
mão nunca reorganiza; bando = mesmo número
adjacente (pode parte); mais forte = mais cartas, ou mesmo tanto e
número maior; recolher bando anterior inteiro ou descartar; passar
compra e insere onde quiser ou descarta; todos passam descarta o
bando e o dono abre; último com cartas perde pinguim, perder os dois
perde o jogo.

Cartas 1–7 e pinguim recortados da imagem enviada pelo Alexandre
(`assets-src/`), embutidos em `cards-data.js`.

Ícone v2: imagem enviada pelo Alexandre (leque 1–7 + pinguim,
`assets-src/icone.jpg`) embutida como favicon, apple-touch 180 e
manifest 192/512; `icon.svg` com a mesma arte embutida.
- **Caret do código + título da sala de teste** (versão 79): no iOS o caret azul aparecia fora do campo do código no popup "Entrar numa sala" — entrada do popup só com opacidade (sem transform) e, com o código focado, sem backdrop-filter no véu nem na janela. Título da configuração de teste: "Sala teste". Só interface, PROTO 2 inalterado.
- **Como jogar revisado** (versão 83): Regras e Como
  mexer curtos, sem narrar animação; contagem com
  cartinhas nos dois oponentes. Sem push.
- **Tela inicial com personagem** (versão 86, sem push):
  avatar ave+cor, placas de madeira, pop-up Seu personagem
  com 7 aves, animações a cada 10s. Assets ?v=86.
- **Correções da tela inicial** (versão 87): sprite na mesma
  caixa da ave, placas sem retângulo, nome vazio apaga só o
  texto, contraste do pop-up. Sem push.
- **Ajustes da tela inicial** (versão 88, sem push): pop-up
  claro na paleta do jogo, texto das placas afastado das
  cordas, nome centralizado, coruja/cartola no sorteio de
  10s, mesma ave nunca anima em dois lugares. Assets ?v=88.
v89 local (sem push): pacote consolidado v88. Indicador de turno com o personagem/cor do jogador da vez nas duas visões (bird=birdDaCor(color) em criar/entrar/setColor/ensurePlayerBirds; coruja=corujas), ave em camada própria na caixa da prancha 900x420 animando a cada 10s com reinício ao trocar turno, nome longo encolhe. Corujas do Como jogar piscam com pálpebras locais independentes aleatórias 2,5–6s (0,26s), fora do sorteio e sem sprite de giro em lugar nenhum. Avatar com círculo interno recortado, sem artefato fora dele. Testes com 2 jogadores alternando turnos nas duas visões.


## v90 (sem push)
Home com partida salva: logo completo sempre visível, Continuar em placa de madeira azul-clara orgânica com ramo, Apagar sublinhado abaixo, espaçamentos comprimidos pra caber sem rolagem. Sem salva, home inalterada.

## v91 (sem push)
Atualização consolidada: home sem rótulo externo, aviso #174C43, rolagem se tela baixa, periquito só leque, corujas 60s, pop-ups madeira, lobby avatares, placar/menu mini aves, resultados avatar sem painel, placar final todos.

## v92
Auditoria item a item da grande atualização (43 itens) sobre a
v91: corrigidas as lacunas que a v91 declarava mas não chegavam
à tela (especificidade de CSS nos pop-ups Entrar/sala teste/
convite/placar, lobby sem cartões escuros e com nomes legíveis,
Mostrar QR abrindo já com o QR, presença real travando o
Começar), rolagem de verdade em tela baixa/teclado sem esconder
controles, nomes da partida salva sem reticências, seletor com
recorte circular e Fechar legível, pulso de seleção sem encolher
nem ficar preso, troca de personagem na sala persistida, leque
do periquito sem fantasma e periquito inclinado apoiado na
placa, resultados sobre jogo escurecido sem painel (salvou um/
dois pinguins reais, avatar do perdedor e dos vencedores com
aro dourado só na conquista, frase do último pinguim), placar
final em janela madeira com selo Perdeu, câmera do QR sem
vazamento ao cancelar/fechar, snapshot de reconexão sem repetir
cenas e chaves anti-repetição zeradas na nova partida. Regras,
sincronização/MQTT e PROTO 2 intactos. Assets ?v=92.

## v93
Correção da mesa deslocada/ampliada no iPhone (relato com captura
~420x912): os campos de nome da sala teste caíam abaixo de 16px
com o teclado aberto e o iOS dava zoom automático, que ficava
preso ao abrir a mesa; como o cálculo de escala usava o
visualViewport cru (dividido pelo zoom), a mesa era dimensionada
para uma tela menor que a real e estourava a largura. Agora
nenhum campo fica abaixo de 16px, largura/altura visíveis são
normalizadas pela escala do visualViewport, fechar modal tira o
foco do campo e há travas de largura (overflow-x clip). Item
11.01 aprovado implementado: modais de momento/conexão, toasts,
convite recebido, Vire o celular, descarte à frente/vazio,
Saindo, espera/erro do vídeo, botões pequenos do topo/lobby e
troca de tela da sala teste em madeira orgânica; opções de sala
como placas creme com avatares (cores publicadas junto aos nomes
no código da sala, compatível com clientes antigos); confirmações
novas em placa madeira para Apagar partida salva e Sair da sala
(cancelar volta sem efeito). Corrigido também o convite recebido
por link (#entrar=...), que quebrava a página em branco. Regras,
sincronização/MQTT e PROTO 2 intactos. Assets ?v=93.

## v94
Enquadramento dentro da área visível mesmo com zoom preso: o
palco (#app) e as camadas fixas (modal, descarte à frente,
cenas de pinguim, brilho da vez, Vire, toast) são posicionados
no retângulo do visualViewport (offset + tamanho) e a geometria
(--esc, leques, mão) é calculada por essa área — com zoom
(pinça, zoom que ficou de versão anterior, Safari que não
desfaz ao fechar o teclado), o jogo se dimensiona como num
aparelho do tamanho da área visível e cabe inteiro, sem cortar
logo, Placar, vez, pinguins, monte ou mão. Sem zoom nada muda.
Campos continuam >=16px; sem maximum-scale/user-scalable=no.
Respiro inferior na mão para as cartas das pontas do leque não
passarem da base. Regras, sincronização/MQTT e PROTO 2
intactos. Assets ?v=94.

## v95
Nenhuma ave com a cabeça cortada: a arte das aves é recortada
rente ao corpo e, nos avatares circulares, vários contextos só
limitavam a largura (88%) — ave alta (águia, pavão, flamingo,
coruja) passava de 100% do diâmetro e o recorte circular
cortava cabeça e pés (lobby, placar, chip do convite, opções
de sala); no seletor "Seu personagem" a altura máxima era
maior que o recorte, cortando o topo da águia, a crista do
pavão e o flamingo; na home e no resultado a ave encostava na
borda. Agora todo avatar circular limita a imagem a 76% do
diâmetro interno nos dois eixos (72% no resultado, que
balança), centrada e com respiro — as sete aves inteiras em
seletor, home, lobby, placar/placar final, resultado, chip do
convite, opções de sala e menu de cores. Indicador de vez e
placas da home não têm recorte circular e não mudam. Só CSS
de enquadramento + versão; regras, sincronização/MQTT e
PROTO 2 intactos. Assets ?v=95.

## v96
Três correções dos vídeos do Alexandre. (1) Home proporcional
no navegador: no Safari as barras comem altura e a tela
inicial (com partida salva) precisava de rolagem; agora, só
fora do app instalado, a home mede o conteúdo real e encolhe
a escala até caber inteira na área visível, sem gesto de
rolagem (com o teclado aberto a rolagem volta). No app web
instalado nenhuma regra nova entra e o tamanho fica o de
antes. (2) Leque do periquito sem corte ao abanar: o recorte
por polígono antigo atravessava o leque e mostrava o fundo
atrás dele ao girar; agora são camadas geradas da arte
original (personagens-data.js, periquitoAnimacao) — base com
o corpo recomposto atrás do leque e camada só do leque+cabo
girando em volta da mão laranja, que fica parada na base.
(3) Coruja sem item branco ao piscar: as pálpebras eram
posicionadas por porcentagem do contêiner, mas desde a v95 a
imagem ocupa 76% do círculo, então elas caíam deslocadas e a
da corujinha aparecia fora da imagem; agora são posicionadas
pela caixa real da imagem, sobre os olhos, em qualquer
contexto. Regras, sincronização/MQTT e PROTO 2 intactos.
Assets ?v=96.

## v97
Ajustes pontuais do pacote consolidado. (1) Apoio das patas
na tela inicial: o periquito do botão Criar uma sala estava
suspenso fora da borda da placa verde; foi reposicionado
para dentro e para baixo, com as duas patas amarelas
apoiadas na borda superior da madeira, e o tucano do botão
Entrar numa sala ajustado com as duas patas azuis sobre a
borda da placa pêssego. As animações não mudam: só o leque
do periquito se move e o tucano inclina o bico com as patas
imóveis. (2) Pinguim da rodada no singular: em cada rodada
um pinguim só está em jogo, então salvar mostra um pinguim
e "salvou um pinguim!", qualquer que seja o saldo, e perder
anima só o pinguim da perda, sem o que fica ao lado. O total
preservado (dois ou um) só aparece no encerramento efetivo
da partida, com a despedida do último pinguim e o placar
final com os saldos verdadeiros. Regras, sincronização/MQTT
e PROTO 2 intactos. Assets ?v=97.

## v98
Texto da cena de salvar no singular: na tela do próprio
jogador, "Você salvou o seu pinguim!"; nas dos demais,
"[Nome] salvou o pinguim dele!". Quantidade animada e
regras inalteradas. Assets ?v=98.

## v99
Continuidade visual das bordas: a meta theme-color e o fundo
do html acompanham a cor composta visível no topo — fundo da
tela (inicial #e9f0b6, mesa #dff0b8) mais o escurecimento do
modal, descarte ou cena de pinguim aberto, na ordem das
camadas — e restauram ao fechar. No app instalado iOS, a
status bar passa a black-translucent para o gradiente do
jogo aparecer atrás do relógio, com o conteúdo protegido
pelas safe areas como antes. Manifesto mantém
theme/background #e9f0b6 (tela de abertura). Limitações:
uma única theme-color não define as duas barras do sistema
de forma independente, Safari/Chrome podem impor contraste
ao chrome, e instalação iOS antiga pode exigir reinstalar
para a nova status bar valer. Regras, animações, MQTT e
PROTO 2 intactos. Assets ?v=99.

## v100
Correção de regressão da v99: no app instalado, a status bar
volta a `default` (black-translucent mudava a altura útil,
a home transbordava e passava a deslizar). A continuidade
das bordas fica no theme-color sincronizado e na
#faixa-topo, agora também sincronizada com a cor composta
do modal/cena. Home fixa, sem rolagem/deslocamento/elástico
(só rola por dentro com o teclado aberto); mesa, gestos das
cartas e rolagem interna de menus/pop-ups preservados.
Assets ?v=100.

## v101
Home cabe inteira também no app instalado: a escala medida
da v96 (encolhe só o mínimo quando transborda) passa a valer
no instalado, corrigindo o rodapé da versão cortado com
partida salva. Quando já cabe, tamanho aprovado inalterado.
Assets ?v=101.

## v102
Fonte exclusiva Graveto do Bosque Manuscrito v0.3 em toda a
interface (fontes/ WOFF+TTF locais, preload, font-display
swap, calt, sem bold/itálico sintéticos, fallback do sistema
para glifos ausentes). Logo, cartas e avatares intactos.
Assets ?v=102.

## v103
Na sala de espera (lobby), tocar no próprio personagem abre
o seletor "Seu personagem"; a troca sincroniza com os demais
(mecanismo trocar-cor existente). Assets ?v=103.

## v104
Fonte substituída pela Graveto do Bosque Legível v0.4
(7 e t/T mais legíveis), embutida no CSS versionado.
Assets ?v=104.

## v105
Música de fundo "Brincadeira no Bosque — sem flauta" em
loop (musica-data.js), controle discreto opção A na home e
junto aos controles na partida, ondas ao ligar/desligar,
preferência salva. Assets ?v=105.

## v106
No vídeo: música para na hora, botão some e retoma ao sair
só se estava tocando; girar o aparelho pausa o vídeo.
Nota reposicionada no lobby (antes do Convite) e em modais
(dentro do canto). Assets ?v=106.

## v107
Música de fundo só fora da partida: toca na tela inicial,
criar/entrar, sala de teste (configuração), lobby e modais;
na tela de jogo e nas animações de ganhou/perdeu (cenas de
pinguim e placar final) ela para na hora e o botão da nota
não existe, como já era no vídeo. Ao voltar para um ambiente
permitido, retoma só se estava tocando; se estava desligada,
continua desligada. Assets ?v=107.
