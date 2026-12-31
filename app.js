/* Nanatoridori online v30 — P2P estado replicado, MQTT AES-GCM,
   código 3 letras/QR. Regra básica 2-6 (sem duelo/cartas da
   frente, decisão do Alexandre). Mão fixa. */
(function(global){'use strict';
var VERSAO_ATUAL=107,PROTO=2,MAX_JOGADORES=6,OK={ok:true};
function err(m){return{ok:false,error:m};}
  /* v86: personagem = ave + cor, uma escolha só (7 aves do
     logotipo). PROTO segue 2: cor antiga de cliente velho ou
     partida salva migra pela tabela abaixo em todo aparelho
     novo, e cliente velho recebe id desconhecido e cai no
     fallback dele sem quebrar a partida. */
  var PLAYER_COLORS = [
    { id: 'cartola', name: 'Ave de cartola', cor: 'Cinza claro', hex: '#9ca3af', filtro: 'grayscale(1) brightness(1.12) contrast(1.02)' },
    { id: 'aguia', name: 'Águia', cor: 'Azul-escuro', hex: '#324775', filtro: 'saturate(1.15) brightness(.8)' },
    { id: 'pavao', name: 'Pavão', cor: 'Azul-turquesa', hex: '#168c9c', filtro: 'hue-rotate(318deg) saturate(1.35) brightness(.95)' },
    { id: 'periquito', name: 'Periquito', cor: 'Verde', hex: '#16804c', filtro: 'hue-rotate(285deg) saturate(1.55) brightness(.82) contrast(1.1)' },
    { id: 'coruja', name: 'Coruja', cor: 'Roxo', hex: '#7935bb', filtro: 'hue-rotate(55deg) saturate(1.55) brightness(.88) contrast(1.1)' },
    { id: 'tucano', name: 'Tucano', cor: 'Laranja', hex: '#f0821d', filtro: 'hue-rotate(180deg) saturate(1.9) brightness(.95) contrast(1.1)' },
    { id: 'flamingo', name: 'Flamingo', cor: 'Rosa', hex: '#dc408c', filtro: 'hue-rotate(115deg) saturate(1.5)' }
  ];
  var CORES_REMOVIDAS = {
    'cinza-claro': 'cartola', 'azul': 'aguia', 'verde': 'periquito',
    'roxo': 'coruja', 'laranja': 'tucano', 'rosa': 'flamingo',
    'vermelho': 'flamingo', 'amarelo': 'tucano',
    'turquesa': 'pavao', 'preto': 'cartola', 'cinza': 'cartola',
    'marrom': 'cartola', 'lima': 'periquito', 'magenta': 'flamingo',
    'azul-marinho': 'aguia', 'coral': 'flamingo',
    'verde-escuro': 'periquito', 'vinho': 'flamingo',
    'dourado': 'tucano', 'lilas': 'coruja', 'ciano': 'pavao'
  };
  function corMigrada(id) {
    if (PLAYER_COLORS.some(function (c) { return c.id === id; })) {
      return id;
    }
    return CORES_REMOVIDAS[id] || null;
  }
  function clarear(hex, fracao) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function mix(c) { return Math.round(c + (255 - c) * fracao); }
    function dois(c) { return ('0' + c.toString(16)).slice(-2); }
    return '#' + dois(mix(r)) + dois(mix(g)) + dois(mix(b));
  }
  function escurecer(hex, fracao) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function mix(c) { return Math.round(c * (1 - fracao)); }
    function dois(c) { return ('0' + c.toString(16)).slice(-2); }
    return '#' + dois(mix(r)) + dois(mix(g)) + dois(mix(b));
  }
  /* texto: variante legível do nome — clareada no fundo escuro,
     escurecida no fundo claro (amarelo some no creme) */
  function playerColorInfo(id, claro) {
    for (var i = 0; i < PLAYER_COLORS.length; i++) {
      if (PLAYER_COLORS[i].id === id) {
        var c = PLAYER_COLORS[i];
        return { id: c.id, name: c.name, cor: c.cor, hex: c.hex, filtro: c.filtro,
          texto: claro
            ? escurecer(c.hex, 0.5)
            : clarear(c.hex, 0.38) };
      }
    }
    /* cor removida na v55 cai na equivalente; desconhecida: azul */
    return playerColorInfo(CORES_REMOVIDAS[id] || 'aguia', claro);
  }
  function corValida(id) {
    return PLAYER_COLORS.some(function (c) { return c.id === id; });
  }
  /* Primeira cor livre para quem não tem padrão nem escolha: azul
     primeiro, depois a ordem da paleta. Com as 8 já usadas (sala
     com mais de 8), a menos usada — repetir o mínimo possível,
     nunca empilhar todo mundo no azul. `counts` = usos por cor. */
  function primeiraCorLivre(counts) {
    var ordem = ['aguia'].concat(PLAYER_COLORS.map(function (c) {
      return c.id;
    }).filter(function (id) { return id !== 'aguia'; }));
    var melhor = ordem[0];
    for (var i = 0; i < ordem.length; i++) {
      if (!counts[ordem[i]]) return ordem[i];
      if (counts[ordem[i]] < counts[melhor]) melhor = ordem[i];
    }
    return melhor;
  }
  /* Cores já definidas pelo Alexandre para a turma dele. */
  var DEFAULT_PLAYER_COLORS = {
    'luciane': 'flamingo', 'eduardo': 'tucano',
    'alexandre': 'aguia', 'joao paulo': 'periquito'
  };
  function normalizePlayerName(name) {
    var n = String(name || '').trim().toLowerCase();
    if (n.normalize) n = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return n;
  }
  /* Mapa id -> cor das 8 para todos, sem mexer no estado. Quem já
     tem cor válida e ainda não repetida mantém; cor removida na
     v55 tenta a equivalente; duplicada/removida sem equivalente
     livre cai no padrão do nome ou na primeira livre — sem
     colisão até 8 pessoas, repetindo a menos usada acima disso.
     Determinístico pela ordem dos jogadores: igual em todos os
     aparelhos ao migrar partida salva/snapshot antigo. */
  function assignedPlayerColors(state) {
    var counts = {}, result = {};
    state.players.forEach(function (p) {
      if (corValida(p.color) && !counts[p.color]) {
        result[p.id] = p.color; counts[p.color] = 1;
      }
    });
    state.players.forEach(function (p) {
      if (result[p.id]) return;
      var migrada = corMigrada(p.color);
      var padrao = DEFAULT_PLAYER_COLORS[normalizePlayerName(p.name)];
      var color = (migrada && !counts[migrada]) ? migrada
        : (padrao && !counts[padrao]) ? padrao
        : primeiraCorLivre(counts);
      result[p.id] = color;
      counts[color] = (counts[color] || 0) + 1;
    });
    return result;
  }
  function ensurePlayerColors(state) {
    var map = assignedPlayerColors(state);
    state.players.forEach(function (p) { p.color = map[p.id]; });
    return state;
  }
  /* Cor de quem está entrando: a escolhida (migrada, se for da
     paleta antiga) vale se estiver livre; senão o padrão do nome
     (se livre) ou a primeira livre — nunca rouba de quem já está
     na sala. Com as 8 usadas, a menos usada. */
  function pickPlayerColor(state, name, wanted) {
    var counts = {};
    var map = assignedPlayerColors(state);
    Object.keys(map).forEach(function (id) {
      counts[map[id]] = (counts[map[id]] || 0) + 1;
    });
    var querida = corMigrada(wanted);
    if (querida && !counts[querida]) return querida;
    var padrao = DEFAULT_PLAYER_COLORS[normalizePlayerName(name)];
    if (padrao && !counts[padrao]) return padrao;
    return primeiraCorLivre(counts);
  }

  /* v45: uma ave do logo por usuário, sorteada sem repetir
     enquanto houver ave livre; se um dia houver mais pessoas
     que as 7 aves, repete a menos usada (sorteio entre as
     menos usadas). Fica no estado replicado: todo mundo vê a
     mesma ave para a mesma pessoa, inclusive ao reconectar. */
  var BIRDS = ['periquito', 'pavao', 'tucano', 'flamingo',
    'corujas', 'aguia', 'cartola'];
  function birdValida(id) { return BIRDS.indexOf(id) >= 0; }
  /* v89: a ave do indicador É o personagem/cor escolhido
     (coruja no seletor = corujas nas camadas do indicador) */
  function birdDaCor(cor) {
    var id = corMigrada(cor) || 'aguia';
    return id === 'coruja' ? 'corujas' : id;
  }
  function pickBird(state) {
    var counts = {};
    (state.players || []).forEach(function (p) {
      if (birdValida(p.bird)) counts[p.bird] = (counts[p.bird] || 0) + 1;
    });
    var menor = Infinity;
    BIRDS.forEach(function (b) {
      menor = Math.min(menor, counts[b] || 0);
    });
    var candidatas = BIRDS.filter(function (b) {
      return (counts[b] || 0) === menor;
    });
    return candidatas[Math.floor(rand(state) * candidatas.length)];
  }
  /* Partida salva/snapshot antigo sem aves (ou com ave inválida/
     repetida havendo ave livre): completa pelo RNG do próprio
     estado, igual em todos os aparelhos. Quem já tem ave válida
     mantém; repetida só fica se todas as 7 já estiverem usadas
     e ela for das menos usadas. */
  function ensurePlayerBirds(state) {
    state.players.forEach(function (p) { p.bird = birdDaCor(p.color); });
    return state;
  }

  /* ---------------- RNG com estado (persiste junto da partida) ------
   * xoshiro128** com a semente de 16 bytes guardada no estado
   * replicado (rngState + rngExtra): distribuição e sorteio saem
   * iguais em todos os aparelhos, sem anfitrião decidindo. */
  function rotl32(x, k) { return ((x << k) | (x >>> (32 - k))) >>> 0; }
  function expandirSemente(seed) {
    var z = seed >>> 0, palavras = [];
    for (var i = 0; i < 4; i++) {
      z = (z + 0x9E3779B9) >>> 0;
      var t = z;
      t = Math.imul(t ^ (t >>> 16), 0x21F0AAAD);
      t = Math.imul(t ^ (t >>> 15), 0x735A2D97);
      palavras.push((t ^ (t >>> 15)) >>> 0);
    }
    if (!palavras[0] && !palavras[1] && !palavras[2] && !palavras[3]) {
      palavras[0] = 0x9E3779B9; // xoshiro não pode ficar todo zero
    }
    return palavras;
  }
  function palavrasRng(state) {
    var e = state.rngExtra;
    if (!Array.isArray(e) || e.length !== 3 ||
        e.some(function (w) { return typeof w !== 'number'; })) {
      var p = expandirSemente(
        typeof state.rngState === 'number' ? state.rngState : 0);
      state.rngState = p[0];
      state.rngExtra = [p[1], p[2], p[3]];
    }
    return [state.rngState >>> 0, state.rngExtra[0] >>> 0,
      state.rngExtra[1] >>> 0, state.rngExtra[2] >>> 0];
  }
  function rand(state) {
    var s = palavrasRng(state);
    var resultado = Math.imul(rotl32(Math.imul(s[1], 5), 7), 9) >>> 0;
    var t = (s[1] << 9) >>> 0;
    s[2] = (s[2] ^ s[0]) >>> 0;
    s[3] = (s[3] ^ s[1]) >>> 0;
    s[1] = (s[1] ^ s[2]) >>> 0;
    s[0] = (s[0] ^ s[3]) >>> 0;
    s[2] = (s[2] ^ t) >>> 0;
    s[3] = rotl32(s[3], 11);
    state.rngState = s[0];
    state.rngExtra = [s[1], s[2], s[3]];
    return resultado / 4294967296;
  }
  function shuffle(state, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand(state) * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

function novoJogador(id,name,color,bird){return{id:id,name:name,color:color,bird:bird,hand:[],penguins:2,out:false};}
function findPlayer(s,id){return s.players.filter(function(p){return p.id===id;})[0]||null;}
function playerIndex(s,id){for(var i=0;i<s.players.length;i++)if(s.players[i].id===id)return i;return-1;}
function currentPlayer(s){return s.players[s.currentIdx]||null;}
function canStart(s){return s.phase==='lobby'&&s.players.length>=2&&s.players.length<=6;}
function createGame(name,seed,id,color){
 var s={phase:'lobby',seq:0,players:[],round:0,starterIdx:0,currentIdx:0,
  deck:[],discard:[],active:null,pending:null,passes:0,outOrder:[],
  roundLoserId:null,matchLoserId:null,matchWinnerIds:[],
  lastEvent:null,rngState:0};
 if(Array.isArray(seed)&&seed.length)s.rngState=seed[0]>>>0;
 else if(typeof seed==='number')s.rngState=seed>>>0;
 else s.rngState=Math.floor(Math.random()*4294967296)>>>0;
 var corCriador=pickPlayerColor(s,name,color);
 s.players.push(novoJogador(id,String(name||'').trim().slice(0,30),corCriador,birdDaCor(corCriador)));
 return s;}
function dealRound(s,starterIdx){
 var cards=[],uid=0,n,v,i;
 for(v=1;v<=7;v++)for(i=0;i<9;i++)cards.push({uid:'c'+(uid++),value:v});
 shuffle(s,cards);s.discard=[];s.active=null;
 s.pending=null;s.passes=0;s.outOrder=[];s.roundLoserId=null;
 s.players.forEach(function(p){p.out=false;p.hand=[];delete p.front;});
 n=8; /* regra básica também com 2: 8 cartas + baralho de compras */
 s.players.forEach(function(p){p.hand=cards.splice(0,n);});
 s.deck=cards;s.starterIdx=starterIdx;s.currentIdx=starterIdx;
 s.phase='playing';}
function activePlayers(s){return s.players.filter(function(p){return!p.out;});}
function nextActiveIdx(s,from){for(var k=1;k<=s.players.length;k++){var i=(from+k)%s.players.length;if(!s.players[i].out)return i;}return from;}
function stronger(nova,atual){if(!atual)return true;
 return nova.cards.length>atual.cards.length||
 (nova.cards.length===atual.cards.length&&nova.value>atual.value);}
function finishRound(s,loser){
 s.roundLoserId=loser.id;s.phase='roundEnd';s.pending=null;
 loser.penguins=Math.max(0,loser.penguins-1);
  if(loser.penguins===0){s.phase='matchEnd';s.matchLoserId=loser.id;
   s.matchWinnerIds=s.players.filter(function(p){return p.id!==loser.id;}).map(function(p){return p.id;});}
 s.lastEvent={kind:'fimRodada',loserId:loser.id,round:s.round};}
function checkRoundEnd(s){
 var act=activePlayers(s);
 if(act.length===1){finishRound(s,act[0]);return true;}return false;}
function markOutIfEmpty(s,p){
 if(!p.out&&p.hand.length===0){p.out=true;s.outOrder.push(p.id);return true;}
 return false;}
function advanceTurn(s){
 if(checkRoundEnd(s))return;
 s.currentIdx=nextActiveIdx(s,s.currentIdx);}
function afterPlay(s,p,previous){
 if(previous&&previous.cards.length){
  s.pending={playerId:p.id,cards:previous.cards,kind:'collect'};
  s.lastEvent={kind:'recolher',actorId:p.id};return;}
 markOutIfEmpty(s,p);s.passes=0;
 if(!checkRoundEnd(s))advanceTurn(s);}
function resolvePending(s,p,insertAt){
 var pend=s.pending;s.pending=null;
 if(insertAt!==null&&insertAt!==undefined){
  var pos=Math.max(0,Math.min(p.hand.length,insertAt|0));
  p.hand.splice.apply(p.hand,[pos,0].concat(pend.cards));
 }else s.discard=s.discard.concat(pend.cards);
 if(pend.kind==='collect'){markOutIfEmpty(s,p);s.passes=0;
  if(!checkRoundEnd(s))advanceTurn(s);}
 else advanceTurn(s);}
function applyAction(s,actorId,a){
 if(!a||typeof a.type!=='string')return err('Ação inválida.');
 var p=findPlayer(s,actorId);
 switch(a.type){
 case 'addPlayer':{
  if(s.phase!=='lobby')return err('A partida já começou.');
  var np=a.player||{},nome=String(np.name||'').trim().slice(0,30);
  if(!np.id||!nome)return err('Nome inválido.');
  if(findPlayer(s,np.id))return err('Você já está na sala.');
  if(s.players.length>=MAX_JOGADORES)return err('A sala já tem 6 jogadores.');
  var corNovo=pickPlayerColor(s,nome,np.color);
  s.players.push(novoJogador(np.id,nome,corNovo,birdDaCor(corNovo)));
  s.lastEvent={kind:'entrou',actorId:np.id};return OK;}
 case 'removePlayer':{
  if(s.phase!=='lobby')return err('Só antes de começar.');
  if(a.targetId!==actorId)return err('Cada um só tira a si mesmo.');
  var ri=playerIndex(s,actorId);if(ri<0)return err('Jogador não está na sala.');
  s.players.splice(ri,1);s.lastEvent={kind:'saiuDaSala',actorId:actorId};return OK;}
 case 'setColor':{
  if(!p)return err('Jogador não está na sala.');
  var cor=corMigrada(a.color);if(!cor)return err('Cor inválida.');
  if(p.color===cor)return OK;
  var dono=s.players.filter(function(x){return x.color===cor;})[0];
  if(dono){dono.color=p.color;dono.bird=birdDaCor(dono.color);}p.color=cor;p.bird=birdDaCor(cor);
  s.lastEvent={kind:'cor',actorId:actorId};return OK;}
 case 'start':{
  if(!p)return err('Jogador não está na sala.');
  if(!canStart(s))return err('Precisa de 2 a 6 jogadores.');
  s.round=1;s.matchLoserId=null;s.matchWinnerIds=[];
  s.players.forEach(function(x){x.penguins=2;});
  dealRound(s,Math.floor(rand(s)*s.players.length));
  s.lastEvent={kind:'sorteio',starterId:currentPlayer(s).id,round:1};return OK;}
 case 'play':{
  if(s.phase!=='playing'||s.pending)return err('Não dá para jogar agora.');
  if(!p||currentPlayer(s).id!==actorId)return err('Não é a sua vez.');
  var idx=Array.isArray(a.indices)?a.indices.slice():[];
  if(!idx.length)return err('Escolha cartas iguais e juntas na mão.');
  idx.sort(function(x,y){return x-y;});
  for(var i=0;i<idx.length;i++){
   if(idx[i]<0||idx[i]>=p.hand.length||(i&&idx[i]!==idx[i-1]+1))
    return err('As cartas precisam estar juntas na mão.');
   if(p.hand[idx[i]].value!==p.hand[idx[0]].value)
    return err('As cartas precisam ter o mesmo número.');}
  if(Array.isArray(a.frontIndices)&&a.frontIndices.length)
   return err('Não há cartas da frente neste jogo.');
  var cards=idx.map(function(i){return p.hand[i];});
  var nova={ownerId:p.id,value:cards[0].value,cards:cards};
  if(!stronger(nova,s.active))
   return err('Precisa ser mais forte: mesmo tanto e número maior, ou mais cartas.');
  var previous=s.active;
  p.hand=p.hand.filter(function(_,i){return idx.indexOf(i)<0;});
  s.active=nova;s.lastEvent={kind:'jogou',actorId:p.id,value:nova.value,count:cards.length};
  afterPlay(s,p,previous);return OK;}
 case 'pass':{
  if(s.phase!=='playing'||s.pending)return err('Não dá para passar agora.');
  if(!p||currentPlayer(s).id!==actorId)return err('Não é a sua vez.');
  if(!s.active)return err('Área vazia: precisa jogar um bando.');
  s.lastEvent={kind:'passou',actorId:p.id};
  s.passes++;
  var owner=findPlayer(s,s.active.ownerId);
  var needed=activePlayers(s).length-(owner&&!owner.out?1:0);
  if(s.passes>=needed){
   s.discard=s.discard.concat(s.active.cards);
   var leader=(owner&&!owner.out)?owner:s.players[nextActiveIdx(s,playerIndex(s,s.active.ownerId))];
   s.active=null;s.passes=0;s.currentIdx=playerIndex(s,leader.id);
   s.lastEvent={kind:'todosPassaram',actorId:leader.id};
   if(s.deck.length){/* quem passou por último ainda compra abaixo */}
   else return OK;
   // último passe compra antes da nova abertura
   s.pending={playerId:p.id,cards:[s.deck.shift()],kind:'drawAllPass'};
   return OK;}
  if(s.deck.length){
   s.pending={playerId:p.id,cards:[s.deck.shift()],kind:'draw'};}
  else advanceTurn(s);
  return OK;}
 case 'insert':case 'discardPending':{
  if(!s.pending||s.pending.playerId!==actorId)return err('Nada para decidir.');
  if(a.type==='insert'){
   if(typeof a.position!=='number'||a.position<0||a.position>p.hand.length)
    return err('Posição inválida.');}
  var kind=s.pending.kind;
  if(kind==='drawAllPass'){
   var pend=s.pending;s.pending=null;
   if(a.type==='insert')p.hand.splice(a.position,0,pend.cards[0]);
   else s.discard.push(pend.cards[0]);
   return OK;} // vez já está com quem abre
  resolvePending(s,p,a.type==='insert'?a.position:null);return OK;}
 case 'nextRound':{
  if(s.phase!=='roundEnd')return err('A rodada não acabou.');
  if(!p)return err('Jogador não está na sala.');
  /* v49: guardar quem perdeu ANTES de redistribuir — dealRound
     limpa roundLoserId, e ler depois gravava starterId null no
     evento. Estado restaurado sem roundLoserId recupera o
     perdedor do evento fimRodada; sem nenhum dos dois, abre o
     índice atual válido em vez de travar com currentIdx -1.
     A redistribuição em si já era a de início: baralho novo de
     63 embaralhado, 8 cartas cada, mesa/descarte/pendência/
     passes/fora limpos, pinguins preservados, perdedor abre. */
  var perdedorId=s.roundLoserId;
  if(!findPlayer(s,perdedorId)&&s.lastEvent&&
     s.lastEvent.kind==='fimRodada')perdedorId=s.lastEvent.loserId;
  var starterIdx=playerIndex(s,perdedorId);
  if(starterIdx<0){
   starterIdx=(typeof s.currentIdx==='number'&&
    s.currentIdx>=0&&s.currentIdx<s.players.length)?s.currentIdx:0;
   perdedorId=s.players[starterIdx].id;}
  s.round++;dealRound(s,starterIdx);
  s.lastEvent={kind:'novaRodada',starterId:perdedorId,round:s.round};return OK;}
 case 'newMatch':{
  if(s.phase!=='matchEnd'&&s.phase!=='roundEnd')return err('A partida não acabou.');
  s.phase='lobby';s.round=0;s.active=null;s.pending=null;s.deck=[];s.discard=[];
  s.players.forEach(function(x){x.hand=[];delete x.front;x.out=false;x.penguins=2;});
  s.lastEvent={kind:'novaPartida',actorId:actorId};return OK;}
 }
 return err('Ação desconhecida.');}
function viewFor(s,playerId,presence){
 presence=presence||{};
 var me=findPlayer(s,playerId);
 return{phase:s.phase,round:s.round,youId:playerId,
  deckCount:s.deck.length,discard:s.discard.slice(),
  active:s.active?{ownerId:s.active.ownerId,value:s.active.value,cards:s.active.cards.slice()}:null,
  pending:s.pending?{playerId:s.pending.playerId,kind:s.pending.kind,
   cards:(s.pending.playerId===playerId||s.pending.kind==='collect')?s.pending.cards.slice():s.pending.cards.map(function(){return null;})}:null,
  currentId:currentPlayer(s)?currentPlayer(s).id:null,
  roundLoserId:s.roundLoserId,matchLoserId:s.matchLoserId,
  matchWinnerIds:s.matchWinnerIds.slice(),lastEvent:s.lastEvent,
  you:me?{id:me.id,hand:me.hand.slice()}:null,
  players:s.players.map(function(p){return{id:p.id,name:p.name,color:p.color,bird:p.bird,
   penguins:p.penguins,out:p.out,handCount:p.hand.length,
   connected:presence[p.id]===true};})};}
/* v78: estado da sala de teste secreta — mesmo motor e mesmas
   regras da sala real (2 a 6, 8 cartas cada, sem duelo/pontos),
   criado e jogado só neste aparelho: sem MQTT, sem convite e
   sem partida salva. Nomes vazios viram "Jogador N"; cores e
   aves saem pelas mesmas escolhas da entrada real (cor do
   primeiro nome/cor escolhida, padrão do nome, primeira livre;
   ave sorteada sem repetir). */
function nomesTesteLimpos(nomes){
 var lista=Array.isArray(nomes)?nomes:[];
 var qtd=Math.max(2,Math.min(MAX_JOGADORES,lista.length||2));
 var limpos=[];
 for(var i=0;i<qtd;i++){
  var nome=String(lista[i]==null?'':lista[i]).trim().slice(0,30);
  limpos.push(nome||('Jogador '+(i+1)));}
 return limpos;}
function coresDosNomesTeste(nomes,corPrimeiro){
 var limpos=nomesTesteLimpos(nomes),falso={players:[]},cores=[];
 limpos.forEach(function(nome,i){
  var cor=pickPlayerColor(falso,nome,i===0?corPrimeiro:null);
  cores.push(cor);
  falso.players.push({id:'teste-'+(i+1),name:nome,color:cor});});
 return cores;}
function criarEstadoTeste(nomes,seed,corPrimeiro){
 var limpos=nomesTesteLimpos(nomes);
 var s=createGame(limpos[0],seed,'teste-1',corPrimeiro);
 for(var i=1;i<limpos.length;i++){
  var r=applyAction(s,'teste-'+(i+1),{type:'addPlayer',
   player:{id:'teste-'+(i+1),name:limpos[i]}});
  if(!r.ok)throw new Error(r.error);}
 var inicio=applyAction(s,'teste-1',{type:'start'});
 if(!inicio.ok)throw new Error(inicio.error);
 return s;}
/* v80: replay da sala de teste — o histórico guarda um retrato
   do estado a cada ação (só no teste, só neste aparelho) e cada
   tela lembra até qual seq já viu. Ao trocar pra uma tela, as
   transições depois do seq visto dela são as ações que
   aconteceram enquanto ela não estava sendo vista, na ordem. */
function transicoesReplayTeste(historico,vistoSeq){
 var fila=[];
 if(!Array.isArray(historico))return fila;
 for(var i=1;i<historico.length;i++){
  var depois=historico[i];
  if(depois&&typeof depois.seq==='number'&&depois.seq>vistoSeq)
   fila.push({antes:historico[i-1],depois:depois});}
 return fila;}
/* poda o histórico sem tirar o retrato "antes" de quem ainda
   está atrasado: só sai transição que TODAS as telas já viram */
function podarHistoricoTeste(historico,visto){
 if(!Array.isArray(historico)||historico.length<2)return historico;
 var min=Infinity;
 Object.keys(visto||{}).forEach(function(id){
  if(typeof visto[id]==='number')min=Math.min(min,visto[id]);});
 if(min===Infinity)return historico;
 var corte=0;
 while(corte<historico.length-1&&historico[corte+1]&&
   historico[corte+1].seq<=min)corte++;
 return historico.slice(corte);}
/* v81: próximo usuário da sala de teste em ciclo, na ordem da
   mesa (a mesma do botãozinho de cores): com 2 alterna, com
   3–6 avança um por toque e volta ao início. Tela atual fora
   da lista cai na primeira; sem jogadores, nada. */
function proximaTelaTeste(players,atualId){
 if(!Array.isArray(players)||!players.length)return null;
 var i=-1;
 for(var j=0;j<players.length;j++)
  if(players[j]&&players[j].id===atualId){i=j;break;}
 return players[(i+1)%players.length].id;}
function sanitizeState(state){
 var copy=JSON.parse(JSON.stringify(state||{}));
 if(typeof copy.seq!=='number'||isNaN(copy.seq))copy.seq=0;
 if(!Array.isArray(copy.players))copy.players=[];
 if(!Array.isArray(copy.deck))copy.deck=[];
 /* partida salva/snapshot da v9 ou anterior pode trazer o duelo
    removido: as cartas da frente voltam ao baralho (nenhuma some)
    e a rodada segue na regra básica; próxima rodada já é 8 cada */
 delete copy.duel;delete copy.pontos; /* regras de pontos removidas */
 copy.players.forEach(function(p){
  if(!Array.isArray(p.hand))p.hand=[];
  if(Array.isArray(p.front)&&p.front.length)copy.deck=copy.deck.concat(p.front);
  delete p.front;
  if(typeof p.penguins!=='number')p.penguins=2;
  delete p.points;p.out=!!p.out;});
 ensurePlayerColors(copy);
 ensurePlayerBirds(copy);
 if(!Array.isArray(copy.deck))copy.deck=[];
 if(!Array.isArray(copy.discard))copy.discard=[];
 if(!Array.isArray(copy.outOrder))copy.outOrder=[];
 if(!Array.isArray(copy.matchWinnerIds))copy.matchWinnerIds=[];
 if(typeof copy.round!=='number')copy.round=0;
 if(typeof copy.currentIdx!=='number')copy.currentIdx=0;
 if(typeof copy.starterIdx!=='number')copy.starterIdx=0;
 if(typeof copy.passes!=='number')copy.passes=0;
 if(typeof copy.rngState!=='number')copy.rngState=0;
 if(!Array.isArray(copy.rngExtra)||copy.rngExtra.length!==3||
  copy.rngExtra.some(function(w){return typeof w!=='number';}))delete copy.rngExtra;
 return copy;}
  /* ---------------- Relay público criptografado (MQTT) ----------------
   * Quem cria a sala gera um segredo de 128 bits que só vai no convite
   * (QR Code) ou no convite retido cifrado pela chave do código de 3
   * letras. Os nomes dos tópicos MQTT são derivados de
   * SHA-256(segredo) — o segredo nunca aparece no tópico — e cada
   * mensagem é cifrada com AES-GCM usando o segredo como chave, então
   * o servidor público só repassa texto cifrado. Todos publicam e
   * escutam o mesmo tópico da sala (peer-to-peer).
   *
   * Servidor (broker): quem cria tenta os servidores na ordem da lista
   * e fica no primeiro que responder; o índice desse servidor vai no
   * convite. Quem entra conecta SOMENTE nesse servidor (com reconexão
   * automática): cair para outro servidor não adiantaria, porque
   * celulares em servidores diferentes nunca se encontram. */
  var BROKERS = [
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];

  var B64URL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function bytesToB64url(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      out += B64URL_CHARS[a >> 2];
      out += B64URL_CHARS[((a & 3) << 4) | ((b || 0) >> 4)];
      if (b != null) out += B64URL_CHARS[((b & 15) << 2) | ((c || 0) >> 6)];
      if (c != null) out += B64URL_CHARS[c & 63];
    }
    return out;
  }
  function b64urlToBytes(text) {
    var clean = String(text || '').replace(/[^A-Za-z0-9_-]/g, '');
    var bytes = [], acc = 0, bits = 0;
    for (var i = 0; i < clean.length; i++) {
      var v = B64URL_CHARS.indexOf(clean[i]);
      if (v === -1) continue;
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); }
    }
    return new Uint8Array(bytes);
  }
  function randomBytes(n) {
    var bytes = new Uint8Array(n);
    global.crypto.getRandomValues(bytes);
    return bytes;
  }
  function randomHex(nBytes) {
    return Array.prototype.map.call(randomBytes(nBytes), function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }

  /* Convite: "<índice do servidor>.<segredo em base64url>" */
  function encodeInvite(secretBytes, brokerIndex) {
    return brokerIndex + '.' + bytesToB64url(secretBytes);
  }
  function decodeInvite(text) {
    var raw = String(text || '').trim();
    var m = raw.match(/entrar=([0-9]+\.[A-Za-z0-9_-]+)/) ||
            raw.match(/^([0-9]+\.[A-Za-z0-9_-]+)$/);
    if (!m) throw new Error('Esse convite não é um convite do jogo.');
    var dot = m[1].indexOf('.');
    var brokerIndex = Number(m[1].slice(0, dot));
    var secret = b64urlToBytes(m[1].slice(dot + 1));
    if (!(brokerIndex >= 0 && brokerIndex < BROKERS.length) ||
        secret.length !== 16) {
      throw new Error('Convite incompleto ou danificado.');
    }
    return { brokerIndex: brokerIndex, secret: secret };
  }
  function inviteUrl(baseUrl, secretBytes, brokerIndex) {
    /* ?v=N força o celular de quem entra a buscar a página nova em vez
       de uma cópia antiga guardada; o convite vai no #fragmento */
    return String(baseUrl).split('#')[0].split('?')[0] +
      '?v=' + VERSAO_ATUAL + '#entrar=' +
      encodeInvite(secretBytes, brokerIndex);
  }

  /* Código curto da sala: 3 letras, sempre letras (nunca números nem
     caractere especial), sem letras ambíguas (I/L/O ficam fora, pela
     legibilidade). O código é independente do segredo da sala: nasce
     sorteado, fica guardado na partida salva, viaja entre os pares e
     pode ser trocado pela setinha ↻ sem desconectar ninguém. Como 3
     letras colidem (23^3), quem gera confere antes se o código está
     livre e quem entra pelo código confere os candidatos (ver
     chooseCodeCandidates): se houver mais de uma sala com o mesmo
     código, ele escolhe pela lista de quem já está nela. */
  var ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  function normalizeRoomCode(text) {
    var clean = String(text || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length !== 3) return null;
    for (var i = 0; i < clean.length; i++) {
      if (ROOM_CODE_CHARS.indexOf(clean[i]) === -1) return null;
    }
    return clean;
  }
  /* v78: XXX é a sala de teste secreta (só neste aparelho, sem
     rede) — nunca é gerado nem adotado como código de sala real */
  var CODIGO_TESTE = 'XXX';
  function ehCodigoTeste(texto) {
    return normalizeRoomCode(texto) === CODIGO_TESTE;
  }
  function randomRoomCode() {
    var code;
    do {
      var bytes = randomBytes(3);
      code = '';
      for (var i = 0; i < 3; i++) {
        code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
      }
    } while (code === CODIGO_TESTE);
    return code;
  }
  function sha256Bytes(parts) {
    var total = 0;
    parts.forEach(function (part) { total += part.length; });
    var buf = new Uint8Array(total), pos = 0;
    parts.forEach(function (part) { buf.set(part, pos); pos += part.length; });
    return global.crypto.subtle.digest('SHA-256', buf)
      .then(function (hash) { return new Uint8Array(hash); });
  }
  /* O convite também fica guardado (retido) num tópico derivado do
     hash do código, cifrado com chave derivada do próprio código
     (PBKDF2): quem digita o código certo encontra e abre o convite;
     o tópico não contém o código em claro nem o segredo. */
  function roomCodeTopic(code) {
    return sha256Bytes([new TextEncoder().encode(
        'nanatoridori-codigo-topico-v1:' + code)])
      .then(function (hash) {
        var hex = Array.prototype.map.call(hash, function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('').slice(0, 32);
        return 'nanatoridori1/codigo/' + hex;
      });
  }
  function importCodeKey(code) {
    return global.crypto.subtle.importKey('raw',
      new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return global.crypto.subtle.deriveKey(
          { name: 'PBKDF2',
            salt: new TextEncoder().encode('nanatoridori-codigo-chave-v1'),
            iterations: 100000, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false,
          ['encrypt', 'decrypt']);
      });
  }
  /* Conteúdo retido do código: JSON com o convite, o próprio código,
     quando foi publicado (ts), quem já está na sala e a fase — é o que
     permite conferir colisão de código. Código trocado pela ↻ deixa
     um aviso de revogado no código antigo. */
  function encryptInviteForCode(code, inviteText, meta) {
    var iv = randomBytes(12);
    var inner = JSON.stringify({
      v: 1, invite: inviteText || null, code: code,
      ts: (meta && meta.ts) || Date.now(),
      revogado: !!(meta && meta.revogado),
      nomes: (meta && meta.nomes) || [],
      cores: (meta && meta.cores) || [],
      fase: (meta && meta.fase) || null
    });
    return importCodeKey(code).then(function (key) {
      return global.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv,
          additionalData: new TextEncoder().encode(
            'nanatoridori-codigo-convite-v1') },
        key, new TextEncoder().encode(inner));
    }).then(function (cipher) {
      return JSON.stringify({ v: 1, iv: bytesToB64url(iv),
        data: bytesToB64url(new Uint8Array(cipher)) });
    });
  }
  function decryptInviteWithCode(code, text) {
    var env;
    try { env = JSON.parse(text); } catch (e) { return Promise.resolve(null); }
    if (!env || env.v !== 1 || typeof env.iv !== 'string' ||
        typeof env.data !== 'string') return Promise.resolve(null);
    return importCodeKey(code).then(function (key) {
      return global.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64urlToBytes(env.iv),
          additionalData: new TextEncoder().encode(
            'nanatoridori-codigo-convite-v1') },
        key, b64urlToBytes(env.data));
    }).then(function (plain) {
      var inner = JSON.parse(new TextDecoder().decode(plain));
      if (!inner || inner.v !== 1) return null;
      return { invite: inner.invite || null, code: inner.code || code,
        ts: inner.ts || 0, revogado: !!inner.revogado,
        nomes: Array.isArray(inner.nomes) ? inner.nomes : [],
        cores: Array.isArray(inner.cores) ? inner.cores : [],
        fase: inner.fase || null };
    }).catch(function () { return null; }); // código errado/adulterado
  }
  /* Dos convites retidos encontrados nos servidores para um código,
     decide: salas distintas (segredos diferentes) viram candidatos —
     quem entra escolhe se houver mais de uma; aviso de código trocado
     mais novo que qualquer convite significa código antigo revogado. */
  function chooseCodeCandidates(candidates) {
    var porSegredo = {}, revogadoTs = -1;
    (candidates || []).forEach(function (c) {
      if (!c) return;
      if (c.revogado) {
        if ((c.ts || 0) > revogadoTs) revogadoTs = c.ts || 0;
        return;
      }
      if (!c.invite) return;
      var segredo;
      try { segredo = bytesToB64url(decodeInvite(c.invite).secret); }
      catch (e) { return; }
      if (!porSegredo[segredo] || (c.ts || 0) > (porSegredo[segredo].ts || 0)) {
        porSegredo[segredo] = c;
      }
    });
    var salas = Object.keys(porSegredo).map(function (k) {
      return porSegredo[k];
    }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    if (!salas.length) {
      return revogadoTs >= 0 ? { revogado: true, salas: [] }
        : { revogado: false, salas: [] };
    }
    if (revogadoTs > (salas[0].ts || 0) && salas.length === 1) {
      return { revogado: true, salas: [] };
    }
    return { revogado: false, salas: salas };
  }

  function deriveTopics(secretBytes) {
    return global.crypto.subtle.digest('SHA-256', secretBytes)
      .then(function (hash) {
        var hex = Array.prototype.map.call(new Uint8Array(hash),
          function (b) {
            return ('0' + b.toString(16)).slice(-2);
          }).join('').slice(0, 32);
        return { sala: 'nanatoridori1/' + hex + '/sala', room: hex };
      });
  }
  function importRoomKey(secretBytes) {
    return global.crypto.subtle.importKey('raw', secretBytes,
      { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  function envelopeAad(from, to, seq) {
    return new TextEncoder().encode(from + '|' + to + '|' + seq);
  }
  /* Envelope: campos de roteamento em claro (from/to/seq), conteúdo
     cifrado. from/to/seq também vao como dados autenticados: mexer
     neles invalida a mensagem. */
  function encryptEnvelope(key, from, to, seq, message) {
    var iv = randomBytes(12);
    var plain = new TextEncoder().encode(JSON.stringify(message));
    return global.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv,
        additionalData: envelopeAad(from, to, seq) },
      key, plain).then(function (cipher) {
        return JSON.stringify({
          v: 1, from: from, to: to, seq: seq,
          iv: bytesToB64url(iv),
          data: bytesToB64url(new Uint8Array(cipher))
        });
      });
  }
  function decryptEnvelope(key, text) {
    var env;
    try { env = JSON.parse(text); } catch (e) { return Promise.resolve(null); }
    if (!env || env.v !== 1 || typeof env.from !== 'string' ||
        typeof env.to !== 'string' || typeof env.seq !== 'number' ||
        typeof env.iv !== 'string' || typeof env.data !== 'string') {
      return Promise.resolve(null);
    }
    return global.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64urlToBytes(env.iv),
        additionalData: envelopeAad(env.from, env.to, env.seq) },
      key, b64urlToBytes(env.data)).then(function (plain) {
        var message = JSON.parse(new TextDecoder().decode(plain));
        return { from: env.from, to: env.to, seq: env.seq,
          message: message };
      }).catch(function () { return null; }); // chave errada/adulterado
  }

  /* Dedupe limitado (QoS 1 pode entregar duplicado) e guarda de
     sequência por remetente. */
  function makeDeduper(limit) {
    var seen = {}, order = [];
    return {
      isDuplicate: function (id) {
        if (seen[id]) return true;
        seen[id] = true; order.push(id);
        if (order.length > (limit || 500)) delete seen[order.shift()];
        return false;
      }
    };
  }
  function makeSeqGuard() {
    var lastBySender = {};
    return {
      accept: function (sender, seq) {
        if (typeof seq !== 'number') return false;
        if (lastBySender[sender] != null && seq <= lastBySender[sender]) {
          return false;
        }
        lastBySender[sender] = seq;
        return true;
      }
    };
  }

  /* v36: o jogo é em retrato também no iPad/tablet (prévia
     aprovada). O iPadOS pode se apresentar como Macintosh; com
     vários pontos de toque e tela grande, continua sendo iPad. */
  function tipoAparelhoTela(menorLadoTela, temToque, agente, pontosToque) {
    var menor = Number(menorLadoTela) || 0;
    var ua = String(agente || '');
    if (/iPhone|iPod/i.test(ua)) return 'celular';
    if (/iPad/i.test(ua)) return 'ipad';
    if (/Macintosh/i.test(ua) && Number(pontosToque) > 1 && menor >= 600)
      return 'ipad';
    if (/Tablet/i.test(ua) ||
        (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
    if (menor >= 600) return temToque ? 'tablet' : '';
    return temToque && menor > 0 ? 'celular' : '';
  }
  function aparelhoCelular(menorLadoTela, temToque, agente) {
    return tipoAparelhoTela(menorLadoTela, temToque, agente) === 'celular';
  }
  /* v72: deitado pela orientação REAL do aparelho, não pela
     proporção da área visível, igual ao Pipoca v75. No Android,
     abrir o teclado encolhe a altura visível para menos que a
     largura e a conta largura>altura fingia paisagem, mostrando
     o aviso de virar ao digitar nome/código.
     screen.orientation.type não muda com o teclado: manda nele
     quando existe; sem ele, campo focado (teclado aberto) nunca
     conta como deitado. Vale celular, iPad e tablet. */
  function deveVirarAparelho(tipo, largura, altura, tipoOrientacao,
      digitando) {
    if (!tipo) return false;
    var orientacao = String(tipoOrientacao || '');
    if (orientacao.indexOf('landscape') === 0) return true;
    if (orientacao.indexOf('portrait') === 0) return false;
    if (digitando) return false;
    return Number(largura) > Number(altura);
  }
  /* Largura útil da coluna. No tablet ela ocupa a tela inteira
     (sem as faixas laterais da coluna antiga de 680px); o respiro
     lateral cresce com a mesma escala do restante da mesa. */
  function larguraConteudoTela(largura, altura, tablet) {
    largura = Number(largura) || 393;
    altura = Number(altura) || 852;
    if (largura < 700) return Math.min(largura, 520) - 28;
    if (!tablet) return Math.min(largura, 680) - 28;
    return largura - 28 * escalaTela(largura - 28, altura);
  }

  /* Geometria dos leques (v17-v19): uma escala só, proporcional
     à tela — iPhone é a base (365x852 de conteúdo = escala 1);
     iPad/tablet crescem na mesma proporção em mão, bando,
     superado, pilhas, pinguins e rótulos, limitados pela altura
     pra caber deitado. Funções puras pra testar qualquer aparelho. */
  function escalaTela(largura,altura){
    largura=largura||365;altura=altura||852;
    return Math.max(.6,Math.min(largura/365,altura/620,1.8));}
  function encaixarLeque(n,disponivel,larguraMax,sobreposicao,passoMin){
    n=Math.max(1,n|0);disponivel=Math.max(60,disponivel);
    var w=Math.min(larguraMax,disponivel);
    if(n===1)return{largura:w,passo:0,total:w};
    var passo=w-sobreposicao;
    if(w+(n-1)*passo>disponivel)passo=(disponivel-w)/(n-1);
    if(passo<passoMin){passo=passoMin;w=disponivel-(n-1)*passo;
      if(w<34){w=34;passo=Math.max(9,(disponivel-w)/(n-1));}}
    return{largura:w,passo:passo,total:w+(n-1)*passo};}
  function geometriaBandos(nAtual,nAnterior,largura,altura,reservaDireita){
    largura=Math.max(200,largura||360);altura=altura||700;
    var esc=escalaTela(largura,altura);
    var comAnterior=nAnterior>0,sobreposicao=6*esc;
    var capAtual=Math.min((comAnterior?72:84)*esc,.17*altura);
    var capAnterior=Math.min(66*esc,.14*altura);
    var precisaAtual=encaixarLeque(nAtual,1e9,capAtual,
      (comAnterior?34:22)*esc,18*esc).total;
    var precisaAnterior=comAnterior?encaixarLeque(nAnterior,1e9,
      capAnterior,20*esc,16*esc).total:0;
    /* v35 iPad: reserva a coluna do descarte (canto superior
       direito) — o bando nunca encosta nele; só desloca/encolhe
       o quanto precisa, respiro visível entre bando e descarte */
    var reserva=Math.max(0,Math.min(reservaDireita||0,largura*.34));
    var larguraUtil=largura-reserva;
    var dispAtual=larguraUtil-16*esc,dispAnterior=0;
    if(comAnterior){
      var livre=larguraUtil-8*esc+sobreposicao;
      if(precisaAtual+precisaAnterior<=livre){
        dispAtual=precisaAtual;dispAnterior=precisaAnterior;}
      else{dispAnterior=Math.max(64*esc,Math.min(livre*.52,
          livre*precisaAnterior/(precisaAtual+precisaAnterior)));
        dispAtual=livre-dispAnterior;}}
    var atual=encaixarLeque(nAtual,dispAtual,capAtual,
      (comAnterior?34:22)*esc,18*esc);
    var anterior=comAnterior?encaixarLeque(nAnterior,dispAnterior,
      capAnterior,20*esc,16*esc):null;
    var grupo=atual.total+(anterior?anterior.total-sobreposicao:0);
    var inicio=Math.max(4*esc,Math.min((largura-grupo)/2,
      larguraUtil-4*esc-grupo));
    var alturaWrap=Math.max(atual.largura,
      anterior?anterior.largura:0)*558/360+22*esc;
    return{atual:atual,anterior:anterior,escala:esc,
      alturaWrap:alturaWrap,
      deslocamentoAtual:inicio+atual.total/2-largura/2,
      direitaGrupo:inicio+grupo,reservaDireita:reserva,
      direitaAnterior:anterior?Math.max(4*esc,
        largura-(inicio+grupo)):0,
      vao:-sobreposicao,sobreposicao:sobreposicao};}
  function geometriaMao(n,largura,altura){
    n=Math.max(1,n|0);largura=Math.max(200,largura||360);
    altura=altura||700;
    var esc=escalaTela(largura,altura);
    var angTotal=Math.min(34,(n-1)*3);
    var w=57*esc,passoMin=17*esc,disponivel=largura-20;
    for(var it=0;it<4;it++){
      var angR=angTotal/2*Math.PI/180,alt=w*558/360;
      var extra=Math.max(0,(w*Math.cos(angR)+alt*Math.sin(angR)-w)/2);
      disponivel=largura-20-2*extra;
      if(n>1&&(disponivel-w)/(n-1)<passoMin)
        w=Math.max(30,disponivel-passoMin*(n-1));
      else break;}
    var passo=n>1?Math.min(w*.62,(disponivel-w)/(n-1)):0;
    if(n>1&&passo<9){passo=9;w=Math.max(30,disponivel-(n-1)*passo);}
    return{largura:w,passo:passo,total:w+(n-1)*passo,escala:esc,
      angTotal:angTotal,disponivel:disponivel};}
  function direcaoDescarte(dx,dy){return dy<-55&&dx>25;}
  function cloneJson(o) { return JSON.parse(JSON.stringify(o)); }
  function planJoin(state, myId, name) {
    var clean = String(name || '').trim().slice(0, 30);
    var mine = findPlayer(state, myId);
    if (mine) return { kind: 'resume', playerId: mine.id };
    var sameName = state.players.filter(function (p) {
      return p.name.toLowerCase() === clean.toLowerCase();
    })[0];
    if (sameName) return { kind: 'claim', playerId: sameName.id };
    if (state.phase !== 'lobby') {
      return { kind: 'error',
        message: 'A partida já começou e não há um jogador chamado ' +
          clean + ' nela. Confira o nome ou espere a próxima.' };
    }
    if (state.players.length >= MAX_JOGADORES) {
      return { kind: 'error',
        message: 'A sala já tem ' + MAX_JOGADORES + ' jogadores.' };
    }
    return { kind: 'add', playerId: myId };
  }
  /* Entrada explícita (código ou QR Code) manda no destino: mesmo
     havendo partida salva de outra sala, entra na sala do convite. A
     salva só é retomada pelo botão "Continuar partida salva". */
  function entryDestination(saved, invite) {
    if (!saved || !saved.secret || !invite || !invite.secret) {
      return 'sem-salva';
    }
    return saved.secret === bytesToB64url(invite.secret)
      ? 'mesma-sala' : 'outra-sala';
  }
  /* O convite encontrado pelo código tem que ser mesmo daquele código. */
  function inviteMatchesCode(code, found) {
    var normalized = normalizeRoomCode(code);
    if (!normalized || ehCodigoTeste(normalized) ||
        !found || typeof found !== 'object') {
      return Promise.resolve(false);
    }
    return Promise.resolve(normalizeRoomCode(found.code) === normalized &&
      !found.revogado && !!found.invite);
  }

  function makePeer(opts) {
    var peer = {
      peerId: opts.peerId,
      myId: opts.myId || opts.peerId,
      name: opts.name || 'Jogador',
      state: null,
      presence: {}, // playerId -> {name, peer, last, offline}
      joined: false
    };
    var send = opts.send || function () {};
    var onChange = opts.onChange || function () {};
    var onPresence = opts.onPresence || function () {};
    var onIncompatible = opts.onIncompatible || function () {};
    var getRoomCode = opts.getRoomCode || function () { return null; };
    var onRoomCode = opts.onRoomCode || function () {};
    var now = opts.now || function () { return Date.now(); };
    var buffer = {}; // seq -> mensagem de ação esperando o buraco fechar
    var lastApplied = null; // {seq, actor, action, prev} p/ resolver empate
    var syncWanted = false;
    var lastSyncRequestAt = -Infinity;
    var knownRemoteSeq = -1; // maior seq que outro aparelho já anunciou
    var SYNC_RETRY_MS = 4000;
    function noteRemoteSeq(seq) {
      if (typeof seq === 'number' && seq > knownRemoteSeq) {
        knownRemoteSeq = seq;
      }
    }
    function hasGap() {
      var mine = peer.seq();
      return Object.keys(buffer).some(function (k) {
        return Number(k) > mine + 1 || mine < 0;
      });
    }
    function behind() {
      return knownRemoteSeq > peer.seq() || hasGap();
    }
    function caughtUp() {
      if (!behind()) syncWanted = false;
    }

    function emit(to, msg) {
      msg.proto = PROTO;
      send(to, msg);
    }
    peer.emit = emit;
    peer.seq = function () { return peer.state ? peer.state.seq : -1; };

    peer.setGenesis = function (state) {
      peer.state = sanitizeState(state);
      peer.joined = true;
      lastApplied = null;
      buffer = {};
      syncWanted = false;
      noteRemoteSeq(peer.state.seq);
      onChange(peer.state, { kind: 'genesis' });
    };
    peer.adoptSnapshot = function (state) {
      peer.state = sanitizeState(state);
      lastApplied = null;
      noteRemoteSeq(peer.state.seq);
      onChange(peer.state, { kind: 'snapshot' });
      processBuffer();
      caughtUp();
    };
    function codigoAtual() {
      var c = getRoomCode();
      return c && c.code ? { roomCode: c.code, roomCodeTs: c.ts || 0 } : {};
    }
    /* Pedido de snapshot com repetição: uma ação (ou o próprio
       snapshot) perdida no relay não pode travar este aparelho no
       estado velho. Sem force, repete no máximo a cada
       SYNC_RETRY_MS — mas repete, sem ficar preso no syncWanted. */
    peer.requestSync = function (force) {
      var t = now();
      if (!force && t - lastSyncRequestAt < SYNC_RETRY_MS) return false;
      lastSyncRequestAt = t;
      syncWanted = true;
      emit('todos', Object.assign({ type: 'sync-request',
        playerId: peer.myId, name: peer.name, haveSeq: peer.seq() },
        codigoAtual()));
      return true;
    };
    /* Chamado periodicamente (heartbeat da interface): se este
       aparelho ficou para trás ou há buraco no buffer, pede o
       snapshot de novo até alcançar os outros. */
    peer.checkSync = function () {
      if (behind()) return peer.requestSync();
      caughtUp();
      return false;
    };
    peer.announcePresence = function (to) {
      emit(to || 'todos', Object.assign({ type: 'presenca',
        playerId: peer.myId, name: peer.name, seq: peer.seq() },
        codigoAtual()));
    };
    /* código trocado pela setinha ↻: avisa todos na sala, sem mexer no
       estado do jogo nem desconectar ninguém */
    peer.announceRoomCode = function (code, ts) {
      emit('todos', { type: 'codigo-novo', playerId: peer.myId,
        name: peer.name, roomCode: code, roomCodeTs: ts || Date.now() });
    };
    peer.askPresence = function () {
      emit('todos', { type: 'quem-esta-ai', playerId: peer.myId,
        name: peer.name });
    };
    peer.announceLeave = function () {
      emit('todos', { type: 'sair', playerId: peer.myId, name: peer.name });
    };

    function commit(trial, actor, action, prev) {
      peer.state = trial;
      lastApplied = { seq: trial.seq, actor: actor,
        action: cloneJson(action), prev: prev };
      noteRemoteSeq(trial.seq);
      caughtUp();
      onChange(peer.state, { kind: 'action', actor: actor, action: action });
    }
    /* Aplica localmente (validando numa cópia) e transmite p/ os outros. */
    peer.doAction = function (action) {
      if (!peer.state) return err('Ainda sincronizando com a sala…');
      var trial = cloneJson(peer.state);
      var result = applyAction(trial, peer.myId, action);
      if (!result.ok) return result;
      var prev = peer.state;
      trial.seq = prev.seq + 1;
      commit(trial, peer.myId, action, prev);
      emit('todos', { type: 'acao', seq: trial.seq, actor: peer.myId,
        playerId: peer.myId, name: peer.name,
        action: cloneJson(action) });
      processBuffer();
      return result;
    };

    function applyRemote(msg) {
      var trial = cloneJson(peer.state);
      var result = applyAction(trial, msg.actor, msg.action);
      if (!result.ok) { peer.requestSync(true); return false; }
      var prev = peer.state;
      trial.seq = msg.seq;
      commit(trial, msg.actor, msg.action, prev);
      return true;
    }
    function processBuffer() {
      if (!peer.state) return;
      var next = buffer[peer.state.seq + 1];
      while (next) {
        delete buffer[next.seq];
        if (!applyRemote(next)) return;
        next = buffer[peer.state.seq + 1];
      }
      Object.keys(buffer).forEach(function (k) {
        if (Number(k) <= peer.state.seq) delete buffer[k];
      });
      if (hasGap()) peer.requestSync();
      else caughtUp();
    }
    function handleAction(msg) {
      if (typeof msg.seq !== 'number' || !msg.action) return;
      noteRemoteSeq(msg.seq);
      if (!peer.state) {
        buffer[msg.seq] = msg;
        peer.requestSync();
        return;
      }
      if (msg.seq === peer.state.seq + 1) {
        applyRemote(msg);
        processBuffer();
        return;
      }
      if (msg.seq > peer.state.seq + 1) {
        buffer[msg.seq] = msg;
        peer.requestSync();
        return;
      }
      /* seq <= atual: duplicada — ou empate de sequência com outra ação */
      if (msg.seq === peer.state.seq && lastApplied &&
          msg.actor !== lastApplied.actor &&
          JSON.stringify(msg.action) !== JSON.stringify(lastApplied.action) &&
          String(msg.actor) < String(lastApplied.actor)) {
        var mine = lastApplied;
        peer.state = mine.prev;
        lastApplied = null;
        if (applyRemote(msg) && mine.actor === peer.myId) {
          peer.doAction(mine.action); // se ainda valer, volta com seq novo
        }
        processBuffer();
      }
    }

    peer.receive = function (from, msg) {
      if (!msg || msg.proto !== PROTO) { onIncompatible(from, msg); return; }
      var presenceWasKnown = !!(msg.playerId &&
        peer.presence[msg.playerId] && !peer.presence[msg.playerId].offline);
      if (msg.playerId) {
        var before = peer.presence[msg.playerId];
        peer.presence[msg.playerId] = {
          name: msg.name || (before && before.name) || '?',
          peer: from, last: now(), offline: msg.type === 'sair'
        };
        if (msg.type === 'presenca' || msg.type === 'sair') {
          onPresence(peer.presence);
        }
      }
      if (msg.roomCode) onRoomCode(msg.roomCode, msg.roomCodeTs || 0, from);
      switch (msg.type) {
        case 'codigo-novo':
          break; // tratado acima, pelo onRoomCode
        case 'acao':
          handleAction(msg);
          break;
        case 'sync-request':
          if (peer.state && peer.joined && from !== peer.peerId) {
            emit(from, Object.assign({ type: 'snapshot',
              playerId: peer.myId, name: peer.name, seq: peer.state.seq,
              state: sanitizeState(peer.state) }, codigoAtual()));
          }
          break;
        case 'snapshot':
          noteRemoteSeq(msg.seq);
          if (msg.state && (!peer.state || msg.seq > peer.state.seq)) {
            peer.adoptSnapshot(msg.state);
          } else if (msg.state && peer.state && peer.joined &&
              msg.seq === peer.state.seq) {
            /* v75: mesmo seq, estados diferentes = cada um jogou
               sem ver o outro (ex.: ação feita com a conexão caída).
               Desempate determinístico igual nos dois aparelhos: o
               estado canônico menor vence; quem tem o menor devolve
               o snapshot pra o outro convergir também. Igual: nada
               (sem duplicar ação/animação). */
            var recebido = JSON.stringify(sanitizeState(msg.state));
            var meu = JSON.stringify(sanitizeState(peer.state));
            if (recebido < meu) peer.adoptSnapshot(msg.state);
            else if (recebido > meu && from !== peer.peerId) {
              emit(from, Object.assign({ type: 'snapshot',
                playerId: peer.myId, name: peer.name,
                seq: peer.state.seq,
                state: sanitizeState(peer.state) }, codigoAtual()));
            }
          } else if (behind()) {
            peer.requestSync();
          }
          break;
        case 'quem-esta-ai':
          if (peer.state && peer.joined) peer.announcePresence(from);
          break;
        case 'presenca':
          /* presença carrega o seq de quem manda: se ele está na
             frente, uma ação se perdeu no caminho — pede snapshot
             já, sem esperar reconectar. */
          noteRemoteSeq(msg.seq);
          if (msg.playerId !== peer.myId &&
              typeof msg.seq === 'number' && msg.seq > peer.seq()) {
            peer.requestSync();
          }
          if (!presenceWasKnown && peer.state && peer.joined &&
              msg.playerId !== peer.myId) {
            peer.announcePresence(from);
          }
          break;
        case 'sair':
          break;
        default:
          break;
      }
    };
    return peer;
  }

var api={createGame:createGame,applyAction:applyAction,viewFor:viewFor,
 canStart:canStart,findPlayer:findPlayer,currentPlayer:currentPlayer,
 stronger:stronger,PLAYER_COLORS:PLAYER_COLORS,
 DEFAULT_PLAYER_COLORS:DEFAULT_PLAYER_COLORS,playerColorInfo:playerColorInfo,
 pickPlayerColor:pickPlayerColor,corMigrada:corMigrada,
 assignedPlayerColors:assignedPlayerColors,ensurePlayerColors:ensurePlayerColors,
 BIRDS:BIRDS,pickBird:pickBird,ensurePlayerBirds:ensurePlayerBirds,birdDaCor:birdDaCor,
 BROKERS:BROKERS,bytesToB64url:bytesToB64url,b64urlToBytes:b64urlToBytes,
 encodeInvite:encodeInvite,decodeInvite:decodeInvite,inviteUrl:inviteUrl,
 deriveTopics:deriveTopics,importRoomKey:importRoomKey,
 ROOM_CODE_CHARS:ROOM_CODE_CHARS,normalizeRoomCode:normalizeRoomCode,
 randomRoomCode:randomRoomCode,roomCodeTopic:roomCodeTopic,
 encryptInviteForCode:encryptInviteForCode,decryptInviteWithCode:decryptInviteWithCode,
 encryptEnvelope:encryptEnvelope,decryptEnvelope:decryptEnvelope,
 makeDeduper:makeDeduper,makeSeqGuard:makeSeqGuard,
 VERSAO_ATUAL:VERSAO_ATUAL,PROTO:PROTO,aparelhoCelular:aparelhoCelular,
 tipoAparelhoTela:tipoAparelhoTela,deveVirarAparelho:deveVirarAparelho,
 larguraConteudoTela:larguraConteudoTela,
 geometriaBandos:geometriaBandos,geometriaMao:geometriaMao,
 escalaTela:escalaTela,
 direcaoDescarte:direcaoDescarte,
 makePeer:makePeer,planJoin:planJoin,entryDestination:entryDestination,
 inviteMatchesCode:inviteMatchesCode,chooseCodeCandidates:chooseCodeCandidates,
 ehCodigoTeste:ehCodigoTeste,criarEstadoTeste:criarEstadoTeste,
 coresDosNomesTeste:coresDosNomesTeste,nomesTesteLimpos:nomesTesteLimpos,
 transicoesReplayTeste:transicoesReplayTeste,
 podarHistoricoTeste:podarHistoricoTeste,
 proximaTelaTeste:proximaTelaTeste,
 sanitizeState:sanitizeState,rand:rand,shuffle:shuffle};
global.NANATORIDORI=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
/* Interface */
var $app=document.getElementById('app'),$modal=document.getElementById('modal'),$toast=document.getElementById('toast');
var ui={role:null,myId:null,view:null,state:null,peer:null,relay:null,relayStatus:null,
 pendingInvite:null,scanner:null,nomeDigitado:null,codigoDigitado:'',inicioAberto:null,
 corInicial:null,corInicialManual:false,qrAberto:false,conviteAberto:false,
 selecionadas:[],placarVisivel:false,descarteAberto:false,descarteAnimou:false,
 descarteSutilChave:null,descarteSutilTimer:null,descarteSutilMostrou:false,buscaCodigo:null,codigoCandidatos:null,
 ultimoEventoSeq:-1,vezDesde:0,contornoVez:null,contornoVezTimer:null,avisoVezPendenteChave:null,quemContagemId:null,quemContagemAte:0,quemContagemTimer:null,
 perdaPinguim:null,perdaPinguimChave:null,perdaPinguimTimer:null,perdaPendente:null,
 perdaDois:null,perdaDoisTimer:null,novaRodadaTimer:null,novaRodadaChave:null,
 salvaPinguim:null,salvaPinguimChave:null,salvaPinguimTimer:null,
 bandoDescarteChave:null,animOponenteFila:[],animOponenteChaves:{},animOponenteOcultando:[],animCartasAtiva:false,animCartasGeracao:0,compradaAnimChave:null,compradaAnimInicio:0,pinguimFila:[],pinguimAtivo:null,pinguimRetryTimer:null,contornoVezPendente:null,salvaPinguimChaves:{},viewFimSegurada:null,
 videoAberto:false,videoBlobUrl:null,videoCarregando:null,
 teste:null,testeConfig:null,maoInicial:null,maoInicialTimer:null,
 escondidoEm:0,ficouOffline:false};
try{var cg=corMigrada(localStorage.getItem('nanatoridori-cor'));
 if(cg){ui.corInicial=cg;ui.corInicialManual=true;}}catch(e){}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function nomeCorHtml(nome,cor,claro){return '<span style="color:'+playerColorInfo(cor,claro).texto+'">'+esc(nome)+'</span>';}
function nomeDeHtml(p,claro){return nomeCorHtml(p?p.name:'?',p&&p.color,claro);}
/* pinguins com o desenho do ícone do app, tingidos na cor da
   pessoa (cor do nome = cor do pinguim) */
function pinguinsHtml(cor,qtd,classe,classeUltimo,estiloUltimo){
 var f=playerColorInfo(cor).filtro||'none',html='';
 for(var i=0;i<qtd;i++)html+='<img class="pinguim-cor '+(classe||'')+
  (i===qtd-1&&classeUltimo?' '+classeUltimo:'')+
  '" src="'+(cartasImg().pinguimIcone||cartasImg().pinguim)+
  '" style="filter:'+f+' drop-shadow(0 2px 3px rgba(23,58,77,.5))'+
  (i===qtd-1&&estiloUltimo?';'+estiloUltimo:'')+'" alt="">';
 return html;}
/* Animação de perder pinguim (v24, das prévias aprovadas): no
   meio da tela de todo mundo, na frente, sem bloco/fundo e sem
   bloquear o toque. Na minha tela não vai meu nome ("Você
   perdeu um pinguim"); o pinguim da direita lá do topo é que
   vai desaparecendo aos poucos (ver renderMesa). O nó fica fora
   do #app, então redesenho da mesa não reinicia a animação. */
function resultadoAvatarHtml(cor,brilho){var info=playerColorInfo(cor);
 return '<span class="resultado-avatar'+(brilho?' brilho':'')+
  '" style="--cor-personagem:'+info.hex+'">'+aveHtml(info.id,'resultado-ave')+'</span>';}
function mostrarPerdaPinguim(info){
 var el=document.getElementById('perda-pinguim');
 if(!el){el=document.createElement('div');el.id='perda-pinguim';
  el.setAttribute('aria-hidden','true');document.body.appendChild(el);}
 var f=playerColorInfo(info.cor).filtro||'none';
 var img=function(classe){return '<img class="'+classe+'" src="'+
  (cartasImg().pinguimIcone||cartasImg().pinguim)+
  '" style="filter:'+f+' drop-shadow(0 6px 8px rgba(23,58,77,.45))" alt="">';};
 var ultimo=info.depois===0;
 el.innerHTML=resultadoAvatarHtml(info.cor,false)+
  (info.eu?'':'<div class="perda-nome" style="color:'+
   playerColorInfo(info.cor,true).texto+'">'+esc(info.nome)+'</div>')+
  '<div class="perda-frase">'+(info.eu?'Você perdeu ':'perdeu ')+
  (ultimo?'o último pinguim':'um pinguim')+'</div>'+
  /* v97: na rodada só um pinguim está em jogo — anima só o
     da perda, sem o que fica ao lado (saldo segue no topo) */
  '<div class="perda-par">'+img('perda-sai')+'</div>';
 el.classList.remove('rodando');void el.offsetWidth;
 el.classList.add('rodando');}

/* Animação de perder os dois pinguins (v31, prévia aprovada):
   diferente da de perder um, em duas fases (~5,2s), no meio da
   tela de TODOS, na frente, sem bloco/fundo e sem bloquear o
   toque — a mesa continua visível atrás. Fase 1: o último
   pinguim de quem perdeu, na cor dele, balança, afunda e some
   aos poucos soltando peninhas (o do topo da tela dele some
   junto, ver renderMesa). Fase 2: entram pulando os pinguins
   dos demais, cada um na sua cor e na quantidade que restou
   (quem tem 1 mostra 1), confetes caindo e a frase dourada.
   O nó fica fora do #app: redesenho não reinicia a cena. */
function mostrarPerdeDois(info){
 var el=document.getElementById('perde-dois');
 if(!el){el=document.createElement('div');el.id='perde-dois';
  el.setAttribute('aria-hidden','true');document.body.appendChild(el);}
 var src=cartasImg().pinguimIcone||cartasImg().pinguim;
 var f=playerColorInfo(info.cor).filtro||'none';
 var total=0;
 info.vencedores.forEach(function(p){
  total+=Math.max(0,Math.min(2,p.penguins));});
 /* muitos vencedores: encolhe pra caber lado a lado na tela */
 var h=total>4?Math.floor(300/total):72,hMeio=Math.round(h*84/72);
 var meio=total===1?0:Math.floor(total/2),venc='',pos=0;
 info.vencedores.forEach(function(p){
  var fp=playerColorInfo(p.cor).filtro||'none';
  for(var i=0;i<Math.max(0,Math.min(2,p.penguins));i++){
   venc+='<img class="dois-vencedor'+(pos===meio?' meio':'')+
    '" src="'+src+'" style="height:calc('+(pos===meio?hMeio:h)+
    'px*var(--esc));filter:'+fp+
    ' drop-shadow(0 6px 8px rgba(23,58,77,.35));animation-delay:'+
    Math.min(pos*0.14,0.7).toFixed(2)+'s" alt="">';pos++;}});
 var penas=[[-52,-130],[-24,-70],[20,80],[50,140]].map(function(d){
  return '<span class="dois-pena" style="--dx:calc('+d[0]+
   'px*var(--esc));--rot:'+d[1]+'deg"></span>';}).join('');
 var coresConfete=['#ffd23e','#ec2f8f','#1e88e5','#1faa59','#ef6c00','#8e44ec'];
 var confetes='';
 for(var k=0;k<22;k++)
  confetes+='<span class="dois-confete" style="left:'+(4+((k*37)%92))+
   '%;background:'+coresConfete[k%coresConfete.length]+
   ';animation-delay:'+((k%7)*0.09).toFixed(2)+'s"></span>';
 var avataresVenc=info.vencedores.map(function(p){
  return resultadoAvatarHtml(p.cor,true);}).join('');
 var frasePerda='o último pinguim'; /* v97: despedida é do último, um só */
 el.innerHTML=resultadoAvatarHtml(info.cor,false)+
  '<div class="dois-txt1">'+(info.eu
   ?'Você perdeu<br>'+frasePerda
   :'<span style="color:'+playerColorInfo(info.cor,true).texto+'">'+
    esc(info.nome)+'</span> perdeu<br>'+frasePerda)+'</div>'+
  '<div class="dois-palco"><img class="dois-perdedor" src="'+src+
  '" style="filter:'+f+
  ' drop-shadow(0 6px 8px rgba(23,58,77,.35))" alt="">'+penas+
  '<div class="dois-vencedores">'+venc+'</div></div>'+
  '<div class="dois-txt2">'+(info.vencedores.length===1
   ?'<span style="color:'+
    playerColorInfo(info.vencedores[0].cor,true).texto+'">'+
    esc(info.vencedores[0].nome)+'</span> venceu!'
   :'Todos os outros<br>vencem juntos!')+'</div>'+
  '<div class="dois-vencedores-avatares">'+avataresVenc+'</div>'+confetes;
 el.classList.remove('rodando');void el.offsetWidth;
 el.classList.add('rodando');}

/* Animação de salvar o pinguim (v28/v50, prévias aprovadas):
   aparece para TODOS quando a mão de alguém zera; quem salvou
   continua assistindo a mesa (sem bloco, sem bloquear toque).
   Sempre um pinguim só, no espaço vago acima do bando, girando
   uma vez no eixo vertical (volta completa, frente e costas);
   no topo de quem salvou, só o da direita gira. */
function pinguimGiroHtml(cor,classe,atraso){
 var f=playerColorInfo(cor).filtro||'none';
 var img=function(c,extra){return '<img class="'+c+'" src="'+
  (cartasImg().pinguimIcone||cartasImg().pinguim)+
  '" style="filter:'+f+(extra||'')+' drop-shadow(0 6px 8px rgba(23,58,77,.45))" alt="">';};
 return '<span class="giro '+classe+'" style="animation-delay:-'+
  atraso.toFixed(3)+'s">'+img('frente')+
  img('verso',' brightness(.16) saturate(.45)')+'</span>';}
function mostrarSalvaPinguim(info){
 var el=document.getElementById('salva-pinguim');
 if(!el){el=document.createElement('div');el.id='salva-pinguim';
  el.setAttribute('aria-hidden','true');document.body.appendChild(el);}
 var qtd=Math.max(1,Math.min(2,info.penguins||1));
 var par=qtd===2?pinguimGiroHtml(info.cor,'salva-giro',0)+
   pinguimGiroHtml(info.cor,'salva-giro',0.35)
  :pinguimGiroHtml(info.cor,'salva-giro unico',0);
 var estrelas='<span class="resultado-estrela e1">★</span>'+
  '<span class="resultado-estrela e2">★</span>'+
  '<span class="resultado-estrela e3">★</span>';
 el.innerHTML=resultadoAvatarHtml(info.cor,true)+
  (info.eu?'':'<div class="salva-nome" style="color:'+
   playerColorInfo(info.cor,true).texto+'">'+esc(info.nome)+'</div>')+
  '<div class="salva-frase">'+(info.eu
   ?(qtd===2?'Você salvou os dois pinguins!':'Você salvou o seu pinguim!')
   :(qtd===2?'salvou os dois pinguins!':'salvou o pinguim dele!'))+'</div>'+
  '<div class="salva-par">'+par+estrelas+'</div>';
 el.classList.remove('rodando');void el.offsetWidth;
 el.classList.add('rodando');}
/* v53: fila única dos pinguins — salvar, perder um e perder
   os dois rodam um por vez, na ordem em que aconteceram, todos
   no espaço acima do bando; a próxima cena só entra quando a
   anterior termina (e depois do voo das cartas, pra não
   sobrepor). A nova rodada agenda no fim da cena de perder
   um, não na detecção.
   v73: com 3+ pessoas e a rodada seguindo (alguém zerou a mão
   e salvou o pinguim, mas ainda há jogo pros demais), a cena
   do salvou é um intervalo sozinha: desde a detecção — ainda
   durante o voo da jogada que zerou a mão — ninguém joga,
   passa, recolhe/descarta nem seleciona/arrasta cartas, voo
   de ação posterior espera atrás da cena e o aviso da vez só
   vem depois; terminou a animação, o jogo continua pros
   demais. Em 2 pessoas (ou quando a rodada acaba) segue a
   sequência de antes, sem travar nada além do que já travava. */
function intervaloSalvaAtivo(){
 if(ui.view&&ui.view.phase==='lobby')return false;
 var agora=Date.now();
 var item=(ui.pinguimAtivo&&ui.pinguimAtivo.tipo==='salva'&&
   ui.pinguimAtivo.info.intervalo)?ui.pinguimAtivo:
  ui.pinguimFila.filter(function(x){return x.tipo==='salva'&&
   x.info.intervalo;})[0];
 if(!item)return false;
 /* trava de segurança: se a cena ficar presa na fila atrás de
    um voo que nunca termina, o intervalo libera em 10s em vez
    de travar a partida (a cena ainda roda quando a fila andar) */
 if(item!==ui.pinguimAtivo&&item.info.detectadoEm&&
    agora-item.info.detectadoEm>10000)return false;
 return true;}
/* v80: replay da sala de teste rodando — enquanto ele mostra
   o que os outros fizeram, a vez/interação desta tela espera
   (igual ao intervalo do salvou). Fora do teste, sempre falso. */
function replayTesteAtivo(){
 return !!(ui.teste&&ui.teste.replay);}
function enfileirarPinguim(item){
 if(ui.pinguimFila.some(function(x){return x.chave===item.chave;})||
    (ui.pinguimAtivo&&ui.pinguimAtivo.chave===item.chave))return;
 ui.pinguimFila.push(item);processarFilaPinguins();}
function processarFilaPinguins(){
 if(ui.pinguimAtivo)return;
 /* voo da jogada que causou a cena roda antes dela; voo de
    ação posterior (esperarSalva) fica atrás do intervalo */
 if(ui.animCartasAtiva||ui.animOponenteFila.some(function(x){
     return !x.esperarSalva;})){
  if(!ui.pinguimRetryTimer)ui.pinguimRetryTimer=setTimeout(
   function(){ui.pinguimRetryTimer=null;processarFilaPinguins();},1600);
  return;}
 var item=ui.pinguimFila.shift();if(!item)return;
 ui.pinguimAtivo=item;
 var reduzido=movimentoReduzido(),duracao=reduzido?60:item.duracao;
 var agora=Date.now();item.info.inicio=agora;
 item.info.ate=agora+duracao;item.info.duracao=duracao;
 if(item.tipo==='salva'){ui.salvaPinguim=item.info;
  mostrarSalvaPinguim(item.info);}
 else if(item.tipo==='perdeDois'){ui.perdaDois=item.info;
  mostrarPerdeDois(item.info);}
 else{ui.perdaPinguim=item.info;mostrarPerdaPinguim(item.info);}
 if(ui.view)render();
 item.timer=setTimeout(function(){
  var el=document.getElementById(item.tipo==='salva'?'salva-pinguim':
   item.tipo==='perdeDois'?'perde-dois':'perda-pinguim');
  if(el)el.classList.remove('rodando');
  if(item.tipo==='salva'){ui.salvaPinguim=null;ui.salvaPinguimTimer=null;}
  else if(item.tipo==='perdeDois'){ui.perdaDois=null;
   ui.perdaDoisTimer=null;}
  else{ui.perdaPinguim=null;ui.perdaPinguimTimer=null;
   agendarNovaRodadaAutomatica(60);}
  ui.pinguimAtivo=null;ui.perdaPendente=null;
  processarFilaPinguins();
  if(ui.view)render();ativarContornoVezPendente();
  tentarAvisoMinhaVez();},duracao+60);
 if(item.tipo==='salva')ui.salvaPinguimTimer=item.timer;
 else if(item.tipo==='perdeDois')ui.perdaDoisTimer=item.timer;
 else ui.perdaPinguimTimer=item.timer;}
function detectarSalvaPinguim(antes,depois){
 if(!antes||!depois||antes.phase!=='playing')return;
 if(depois.phase!=='playing'&&depois.phase!=='roundEnd'&&depois.phase!=='matchEnd')return;
 depois.players.forEach(function(p){
  var antesP=antes.players.filter(function(x){return x.id===p.id;})[0];
  if(!antesP||antesP.out||!p.out||p.handCount!==0||!(p.penguins>0))return;
  var chave=depois.round+':'+p.id+':salvou';
  if(ui.salvaPinguimChaves[chave])return;
  ui.salvaPinguimChaves[chave]=true;ui.salvaPinguimChave=chave;
  enfileirarPinguim({tipo:'salva',chave:chave,duracao:3400,
   info:{playerId:p.id,nome:p.name,cor:p.color,
    eu:p.id===ui.myId,
    /* v97: na rodada um pinguim só está em jogo, qualquer que
       seja o saldo; o total preservado (dois ou um) só aparece
       no encerramento efetivo da partida */
    penguins:depois.phase==='matchEnd'?p.penguins:1,
    final:depois.phase==='matchEnd',
    intervalo:depois.players.length>=3&&depois.phase==='playing',
    detectadoEm:Date.now()}});});}
function detectarPerdaPinguim(antes,depois){
 if(!antes||!depois)return;
 if(antes.phase!=='playing')return;
 if(depois.phase!=='roundEnd'&&depois.phase!=='matchEnd')return;
 var ev=depois.lastEvent;
 if(!ev||ev.kind!=='fimRodada'||!ev.loserId)return;
 var perdedor=depois.players.filter(function(p){return p.id===ev.loserId;})[0];
 var antesP=antes.players.filter(function(p){return p.id===ev.loserId;})[0];
 if(!perdedor||!antesP||!(antesP.penguins>perdedor.penguins))return;
 var chave=depois.round+':'+ev.loserId+':'+perdedor.penguins;
 if(ui.perdaPinguimChave===chave)return;
 ui.perdaPinguimChave=chave;
 if(depois.phase==='matchEnd'&&perdedor.penguins===0){
  enfileirarPinguim({tipo:'perdeDois',chave:chave,duracao:5200,
   info:{loserId:ev.loserId,nome:perdedor.name,cor:perdedor.color,
    eu:ev.loserId===ui.myId,antes:antesP.penguins,depois:perdedor.penguins,
    vencedores:depois.players.filter(function(p){return p.id!==ev.loserId;})
     .map(function(p){return {nome:p.name,cor:p.color,penguins:p.penguins};})}});
  return;}
 enfileirarPinguim({tipo:'perdeUm',chave:chave,duracao:3400,
  info:{loserId:ev.loserId,nome:perdedor.name,cor:perdedor.color,
   eu:ev.loserId===ui.myId,antes:antesP.penguins,
   depois:perdedor.penguins}});}

/* Animações das cartas (v37/v52; fluidez v53): clones fixed
   fora do #app voam sem bloquear o toque e os reais ficam
   ocultos até pousar. Fila única: uma ação termina antes da
   próxima começar (nada de clone removido no meio do voo nem
   real aparecendo estático pra depois animar). Sem esperas
   mortas: o bando do oponente entra da esquerda já no
   primeiro quadro e o superado se move ao mesmo tempo; o
   descarte começa na hora, carta a carta com atraso curto.
   O clone preserva largura, rotação do leque e inclinação do
   bando, e a troca clone->real acontece no mesmo quadro em
   que o voo termina (com um deslize curto de correção se a
   mesa mudou de geometria durante o voo). Movimento reduzido:
   sem voo, mesa já atualizada. */
function abanarLeque(wrap){
 if(!wrap||wrap._animando||movimentoReduzido())return;
 var gemea=document.querySelectorAll('.ave-wrap[data-ave="periquito"]');
 for(var gi=0;gi<gemea.length;gi++)
  if(gemea[gi]!==wrap&&gemea[gi]._animando)return;
 var img=wrap.querySelector('.ave-img');if(!img)return;
 var cam=persImg().periquitoAnimacao;
 if(!cam||!cam.base||!cam.leque)return;
 wrap._animando=true;
 /* v96: camadas geradas da arte original — base com o corpo
    recomposto atrás do leque e camada só do leque+cabo, que
    gira em volta da mão; a mão laranja fica na base, por cima
    da junção. O recorte por polígono antigo cortava o leque
    ao girar e mostrava o fundo atrás dele. */
 var original=img.src;
 var comecar=function(){
  if(!document.contains(wrap)){wrap._animando=false;return;}
  var camada=document.createElement('span');
  camada.className='leque-camada leque-abanando';
  camada.style.backgroundImage='url('+cam.leque+')';
  camada.style.left=img.offsetLeft+'px';
  camada.style.top=img.offsetTop+'px';
  camada.style.width=img.offsetWidth+'px';
  camada.style.height=img.offsetHeight+'px';
  img.src=cam.base;
  wrap.appendChild(camada);
  setTimeout(function(){
   camada.remove();img.src=original;
   wrap._animando=false;},1250);};
 var preBase=new Image(),preLeque=new Image();
 preBase.src=cam.base;preLeque.src=cam.leque;
 if(preBase.decode&&preLeque.decode)
  Promise.all([preBase.decode(),preLeque.decode()])
   .then(comecar).catch(comecar);
 else comecar();}
function movimentoReduzido(){
 return typeof matchMedia==='function'&&
  matchMedia('(prefers-reduced-motion: reduce)').matches;}
/* v82 (prévia preview-cartas-iniciais-desdobrando aprovada,
   SEM o som de cartas batendo — ele não gostou; só o efeito
   visual): no começo da partida e de cada nova rodada, as 8
   cartas iniciais saem do centro, uma a uma, desdobrando em
   leque até pousar na mão. Redesenho no meio continua de onde
   estava (atraso negativo); reconectar/restaurar/snapshot não
   repete (só ação ao vivo sorteio/novaRodada, teste e replay).
   Enquanto desdobra, a mão não aceita gesto e a vez (frase,
   contorno, borda e som da vez) só aparece quando pousa. */
var MAO_INICIAL_TOTAL=1785;
function maoInicialAtiva(){
 return !!(ui.maoInicial&&ui.maoInicial.ate>Date.now());}
function cancelarMaoInicial(){
 if(ui.maoInicialTimer)clearTimeout(ui.maoInicialTimer);
 ui.maoInicialTimer=null;ui.maoInicial=null;}
function iniciarMaoInicial(chave){
 if(!chave||movimentoReduzido())return false;
 if(ui.maoInicial&&ui.maoInicial.chave===chave)return true;
 cancelarMaoInicial();
 var inicio=Date.now();
 ui.maoInicial={chave:chave,inicio:inicio,
  ate:inicio+MAO_INICIAL_TOTAL};
 ui.maoInicialTimer=setTimeout(function(){
  ui.maoInicialTimer=null;ui.maoInicial=null;
  ativarContornoVezPendente();
  if(ui.view)render();tentarAvisoMinhaVez();},
  MAO_INICIAL_TOTAL+60);
 return true;}
function detectarMaoInicial(antes,depois){
 if(!depois||depois.phase!=='playing'||!depois.you||
    !depois.you.hand||depois.you.hand.length!==8)return false;
 var ev=depois.lastEvent||{};
 if(ev.kind!=='sorteio'&&ev.kind!=='novaRodada')return false;
 if(antes&&antes.phase==='playing'&&
    antes.round===depois.round)return false;
 return iniciarMaoInicial('mao-inicial:'+depois.round+':'+
  ui.myId+':'+uidsCartas(depois.you.hand));}
function aplicarMaoInicial(){
 if(!maoInicialAtiva()||!document.querySelector)return;
 var mao=document.querySelector('.mao');if(!mao)return;
 mao.classList.add('desdobrando-inicial');
 var cartas=mao.querySelectorAll('.carta');
 if(cartas.length!==8||!cartas[0].animate)return;
 var decorrido=Date.now()-ui.maoInicial.inicio;
 var caixa=mao.getBoundingClientRect();
 var centroX=caixa.left+caixa.width/2,esc=escalaAtual();
 cartas.forEach(function(el,i){
  var r=el.getBoundingClientRect();
  var dx=centroX-(r.left+r.width/2);
  var rot=parseFloat(el.style.getPropertyValue('--rot'))||0;
  var dy=parseFloat(el.style.getPropertyValue('--dy'))||0;
  var atraso=180+i*155-decorrido;
  if(atraso+520<=0)return;
  el.animate([
   {opacity:0,transform:'translate('+dx.toFixed(1)+'px,'+
     (-235*esc).toFixed(1)+'px) rotate(0deg) rotateY(82deg) scale(.62)'},
   {opacity:1,offset:.18,transform:'translate('+
     (dx*.45).toFixed(1)+'px,'+(-150*esc).toFixed(1)+
     'px) rotate('+(rot*.45).toFixed(1)+
     'deg) rotateY(38deg) scale(.88)'},
   {opacity:1,transform:'rotate('+rot.toFixed(1)+
     'deg) translateY('+dy.toFixed(1)+'px)'}],
   {duration:520,delay:atraso,
    easing:'cubic-bezier(.2,.85,.25,1.12)',fill:'backwards'});});}
function uidsCartas(cards){
 return (cards||[]).map(function(c){return c&&c.uid;}).join(',');}
function infoCarta(el,rotacaoExtra){
 var r=el.getBoundingClientRect(),t='';
 try{t=getComputedStyle(el).transform||'';}catch(e){}
 return{left:r.left,top:r.top,width:r.width,height:r.height,
  largura:el.offsetWidth||r.width,altura:el.offsetHeight||r.height,
  transform:t==='none'?'':t,rotacaoExtra:rotacaoExtra||0};}
function infosCartas(seletor,rotacaoExtra){
 var infos=[];
 document.querySelectorAll(seletor).forEach(function(el){
  infos.push(infoCarta(el,rotacaoExtra));});
 return infos;}
function baseTransform(info){
 return ((info.rotacaoExtra?'rotate('+info.rotacaoExtra+'deg) ':'')+
  (info.transform||'')).trim()||'none';}
function cloneCartaFixa(elOuCarta,info,z){
 var clone;
 if(elOuCarta&&elOuCarta.nodeType===1)clone=elOuCarta.cloneNode(true);
 else{var caixa=document.createElement('div');
  caixa.innerHTML=cartaHtml(elOuCarta);clone=caixa.firstChild;}
 clone.className='carta bando-voa oponente-voa';
 clone.removeAttribute('data-action');clone.removeAttribute('data-i');
 var cx=info.left+info.width/2,cy=info.top+info.height/2;
 clone.style.cssText='left:'+(cx-info.largura/2).toFixed(1)+'px;top:'+
  (cy-info.altura/2).toFixed(1)+'px;width:'+info.largura.toFixed(1)+
  'px;height:'+info.altura.toFixed(1)+'px;z-index:'+z;
 document.body.appendChild(clone);return clone;}
function alvoPilhaDescarte(){
 var pilha=document.querySelector('.pilha-descarte');
 if(pilha){var pr=pilha.getBoundingClientRect();
  if(pr.width)return{cx:pr.left+pr.width/2,cy:pr.top+pr.height/2,
   largura:pr.width};}
 var centro=document.querySelector('.centro-mesa');
 if(!centro)return null;
 var cr=centro.getBoundingClientRect(),esc=escalaAtual(),
  tablet=larguraJanela()>=700;
 var largura=Math.min((tablet?46:52)*esc,alturaJanela()*0.12);
 var direita=document.body.classList.contains('aparelho-tablet')?0:
  (tablet?14:20)*esc;
 return{cx:cr.right-direita-largura/2,
  cy:cr.top+(tablet?2:8)*esc+largura*(558/360)/2,largura:largura};}
function ocultarParaAnimacao(entrada){
 entrada.ate=Date.now()+15000;
 ui.animOponenteOcultando.push(entrada);}
function concluirAnimacaoCartas(item,clones){
 /* v80: voo cancelado ao trocar de tela no teste não conclui
    depois por cima do replay (timer antigo, geração vencida).
    No jogo real a geração nunca muda. */
 if(item&&typeof item.geracao==='number'&&
    item.geracao!==ui.animCartasGeracao)return;
 clones.forEach(function(c){if(c.parentNode)c.remove();});
 ui.animOponenteOcultando=ui.animOponenteOcultando.filter(
  function(o){return o.chave!==item.chave;});
 ui.animCartasAtiva=false;
 if(ui.view)render(); /* revela o real e já dispara a próxima */
 processarFilaPinguins();tentarAvisoMinhaVez();}
function finalizarAnimacaoCartas(item,clones,total,alvos){
 setTimeout(function(){
  var correcoes=[];
  (alvos||[]).forEach(function(a){
   if(!a.clone.parentNode)return;
   var destino=a.centro&&a.centro();if(!destino)return;
   var r=a.clone.getBoundingClientRect();
   var dx=destino.x-(r.left+r.width/2),
    dy=destino.y-(r.top+r.height/2);
   if(Math.abs(dx)>2||Math.abs(dy)>2)
    correcoes.push({clone:a.clone,final:a.final,dx:dx,dy:dy});});
  if(!correcoes.length){concluirAnimacaoCartas(item,clones);return;}
  correcoes.forEach(function(c){
   c.clone.animate([{transform:c.final},
    {transform:'translate('+c.dx.toFixed(1)+'px,'+
     c.dy.toFixed(1)+'px) '+c.final}],
    {duration:140,easing:'cubic-bezier(.22,.9,.28,1)',
     fill:'forwards'});});
  setTimeout(function(){concluirAnimacaoCartas(item,clones);},140);
 },total);}
function centroElemento(el){
 if(!el)return null;var r=el.getBoundingClientRect();
 return r.width?{x:r.left+r.width/2,y:r.top+r.height/2}:null;}
function detectarBandoDescarte(antes,depois){
 if(!antes||!depois||antes.phase!=='playing'||!antes.active)return;
 var ev=depois.lastEvent;
 if(!ev||ev.kind!=='todosPassaram'||depois.active)return;
 if(depois.discard.length!==antes.discard.length+antes.active.cards.length)return;
 var chave=depois.round+':bandoDescarte:'+depois.discard.length+':' +
  uidsCartas(antes.active.cards);
 if(ui.bandoDescarteChave===chave)return;
 ui.bandoDescarteChave=chave;
 if(movimentoReduzido())return;
 var infos=infosCartas('.bando-atual .carta',
  antes.active.ownerId===ui.myId?-4:0);
 if(infos.length!==antes.active.cards.length)return;
 ocultarParaAnimacao({tipo:'bandoDescarte',chave:chave,
  discardLength:depois.discard.length,
  discardUids:uidsCartas(antes.active.cards)});
 ui.animOponenteFila.push({tipo:'bandoDescarte',chave:chave,esperarSalva:intervaloSalvaAtivo(),
  cards:antes.active.cards.slice(),infos:infos});}
function detectarAnimacoesOponente(antes,depois){
 if(!antes||!depois||!ui.myId||antes.phase!=='playing')return;
 if(depois.phase!=='playing'&&depois.phase!=='roundEnd'&&
    depois.phase!=='matchEnd')return;
 if(movimentoReduzido())return;
 var ev=depois.lastEvent||{};
 if(depois.active&&depois.active.ownerId!==ui.myId&&!antes.pending&&
    ev.actorId===depois.active.ownerId&&
    (ev.kind==='jogou'||ev.kind==='recolher')&&
    uidsCartas(antes.active&&antes.active.cards)!==
     uidsCartas(depois.active.cards)){
  var anterior=antes.active?antes.active.cards:[];
  var pend=depois.pending;
  if(anterior.length&&(!pend||pend.kind!=='collect'||
     pend.playerId!==depois.active.ownerId||
     uidsCartas(pend.cards)!==uidsCartas(anterior)))return;
  if(!anterior.length&&pend)return;
  var chaveJogou=depois.round+':jogou:'+depois.active.ownerId+':' +
   uidsCartas(depois.active.cards);
  if(ui.animOponenteChaves[chaveJogou])return;
  ui.animOponenteChaves[chaveJogou]=true;
  var infosAnterior=anterior.length?
   infosCartas('.bando-atual .carta',0):[];
  if(infosAnterior.length!==anterior.length)infosAnterior=[];
  ocultarParaAnimacao({tipo:'jogou',chave:chaveJogou,
   activeUids:uidsCartas(depois.active.cards),
   anteriorUids:uidsCartas(anterior)});
  ui.animOponenteFila.push({tipo:'jogou',chave:chaveJogou,esperarSalva:intervaloSalvaAtivo(),
   anteriorInfos:infosAnterior});
  return;}
 var pendAntes=antes.pending;
 if(pendAntes&&pendAntes.kind==='collect'&&
    pendAntes.playerId!==ui.myId&&!depois.pending&&
    antes.active&&depois.active&&
    uidsCartas(antes.active.cards)===uidsCartas(depois.active.cards)&&
    depois.discard.length===antes.discard.length+pendAntes.cards.length&&
    uidsCartas(depois.discard.slice(-pendAntes.cards.length))===
     uidsCartas(pendAntes.cards)){
  var chaveDesc=depois.round+':descartouAnterior:'+pendAntes.playerId+
   ':'+uidsCartas(pendAntes.cards)+':'+depois.discard.length;
  if(ui.animOponenteChaves[chaveDesc])return;
  ui.animOponenteChaves[chaveDesc]=true;
  var infos=infosCartas('.bando-anterior .carta',6);
  if(infos.length!==pendAntes.cards.length)return;
  ocultarParaAnimacao({tipo:'descartouAnterior',chave:chaveDesc,
   discardLength:depois.discard.length,
   discardUids:uidsCartas(pendAntes.cards)});
  ui.animOponenteFila.push({tipo:'descartouAnterior',chave:chaveDesc,esperarSalva:intervaloSalvaAtivo(),
   cards:pendAntes.cards.slice(),infos:infos});return;}
 if(pendAntes&&pendAntes.kind==='collect'&&
    pendAntes.playerId!==ui.myId&&!depois.pending&&
    antes.active&&depois.active&&
    uidsCartas(antes.active.cards)===uidsCartas(depois.active.cards)&&
    depois.discard.length===antes.discard.length){
  var antesP=antes.players.filter(function(x){
   return x.id===pendAntes.playerId;})[0];
  var depoisP=depois.players.filter(function(x){
   return x.id===pendAntes.playerId;})[0];
  if(!antesP||!depoisP||
     depoisP.handCount!==antesP.handCount+pendAntes.cards.length)return;
  var chaveRec=depois.round+':recolheuAnterior:'+pendAntes.playerId+
   ':'+uidsCartas(pendAntes.cards)+':'+depoisP.handCount;
  if(ui.animOponenteChaves[chaveRec])return;
  ui.animOponenteChaves[chaveRec]=true;
  var infosRec=infosCartas('.bando-anterior .carta',6);
  if(infosRec.length!==pendAntes.cards.length)return;
  ui.animOponenteFila.push({tipo:'recolheuAnterior',chave:chaveRec,esperarSalva:intervaloSalvaAtivo(),
   cards:pendAntes.cards.slice(),infos:infosRec});}}
function executarAnimacoesOponente(){
 if(ui.animCartasAtiva||!ui.animOponenteFila.length)return;
 if(ui.animOponenteFila[0].esperarSalva&&intervaloSalvaAtivo())return;
 var item=ui.animOponenteFila.shift();
 item.geracao=ui.animCartasGeracao;
 ui.animCartasAtiva=true;
 if(movimentoReduzido()){concluirAnimacaoCartas(item,[]);return;}
 var esc=escalaAtual(),clones=[],alvos=[];
 if(item.tipo==='jogou'){
  var atuais=document.querySelectorAll('.bando-atual .carta');
  if(!atuais.length||!atuais[0].animate){
   concluirAnimacaoCartas(item,clones);return;}
  atuais.forEach(function(el,i){
   var info=infoCarta(el,0);if(!info.width)return;
   var clone=cloneCartaFixa(el,info,56+i);clones.push(clone);
   var base=baseTransform(info);
   clone.animate([
    {transform:'translate('+(-330*esc).toFixed(1)+'px,'+
      (18*esc).toFixed(1)+'px) rotate(-7deg) '+base,opacity:0},
    {transform:'translate('+(-165*esc).toFixed(1)+'px,'+
      (-8*esc).toFixed(1)+'px) rotate(-3deg) '+base,opacity:1,
     offset:.45},
    {transform:base,opacity:1}],
    {duration:760,delay:i*45,easing:'cubic-bezier(.22,.9,.28,1)',
     fill:'both'});
   alvos.push({clone:clone,final:base,centro:function(){
    return centroElemento(document.querySelectorAll(
     '.bando-atual .carta')[i]);}});});
  var anteriores=document.querySelectorAll('.bando-anterior .carta');
  if(item.anteriorInfos.length&&
     anteriores.length===item.anteriorInfos.length){
   anteriores.forEach(function(el,i){
    var destino=infoCarta(el,6),origem=item.anteriorInfos[i];
    if(!destino.width||!origem.width)return;
    var clone=cloneCartaFixa(el,origem,54+i);clones.push(clone);
    var dx=(destino.left+destino.width/2)-(origem.left+origem.width/2);
    var dy=(destino.top+destino.height/2)-(origem.top+origem.height/2);
    var final='translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+
     'px) scale('+(destino.largura/origem.largura).toFixed(3)+') '+
     baseTransform(destino);
    clone.animate([
     {transform:baseTransform(origem),opacity:1},
     {transform:final,opacity:1}],
     {duration:760,delay:i*45,easing:'cubic-bezier(.22,.9,.28,1)',
      fill:'both'});
    alvos.push({clone:clone,final:final,centro:function(){
     return centroElemento(document.querySelectorAll(
      '.bando-anterior .carta')[i]);}});});}
  setTimeout(function(){
   var rotulo=document.querySelector('.bando-rotulo');
   if(rotulo)rotulo.classList.remove('animando-entrada');},500);
  finalizarAnimacaoCartas(item,clones,
   760+Math.max(0,atuais.length-1)*45,alvos);return;}
 if(item.tipo==='recolheuAnterior'){
  item.cards.forEach(function(carta,i){
   var info=item.infos[i];if(!info||!info.width)return;
   var clone=cloneCartaFixa(carta,info,57+i);clones.push(clone);
   var base=baseTransform(info);
   clone.animate([
    {transform:base,opacity:1},
    {transform:'translate('+(-150*esc).toFixed(1)+'px,'+
      (-72*esc).toFixed(1)+'px) rotate(-7deg) scale(1.08) '+base,
     opacity:1,offset:.48},
    {transform:'translate('+(-430*esc).toFixed(1)+'px,'+
      (-34*esc).toFixed(1)+'px) rotate(-12deg) scale(.82) '+base,
     opacity:0}],
    {duration:760,delay:i*90,
     easing:'cubic-bezier(.3,.7,.3,1)',fill:'both'});});
  finalizarAnimacaoCartas(item,clones,
   760+Math.max(0,item.cards.length-1)*90,[]);return;}
 if(item.tipo==='descartouAnterior'||item.tipo==='bandoDescarte'){
  var alvo=alvoPilhaDescarte();
  if(!alvo){concluirAnimacaoCartas(item,clones);return;}
  var passo=item.tipo==='bandoDescarte'?70:90;
  item.cards.forEach(function(carta,i){
   var info=item.infos[i];if(!info||!info.width)return;
   var clone=cloneCartaFixa(carta,info,57+i);clones.push(clone);
   var dx=alvo.cx-(info.left+info.width/2),
    dy=alvo.cy-(info.top+info.height/2);
   var escala=alvo.largura/info.largura;
   var final='translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+
    'px) rotate(6deg) scale('+escala.toFixed(3)+')';
   clone.animate([
    {transform:baseTransform(info),opacity:1},
    {transform:'translate('+(dx*.55).toFixed(1)+'px,'+
      (dy*.55-42*esc).toFixed(1)+'px) rotate(10deg) scale('+
      ((1+escala)/2).toFixed(3)+')',opacity:1,offset:.55},
    {transform:final,opacity:1}],
    {duration:680,delay:i*passo,
     easing:'cubic-bezier(.3,.7,.3,1)',fill:'both'});
   alvos.push({clone:clone,final:final,centro:function(){
    return centroElemento(document.querySelector('.pilha-descarte'));}});});
  finalizarAnimacaoCartas(item,clones,
   680+Math.max(0,item.cards.length-1)*passo,alvos);return;}
 concluirAnimacaoCartas(item,clones);}

/* v54/v58: aviso da vez como no Sea Salt & Paper e no Pipoca.
   Ao chegar a minha vez, a borda dourada da tela pisca duas
   vezes, com o som de dois toques subindo e vibração curta;
   nas outras telas, só o contorno da contagem de quem joga
   acende duas vezes. A v54 desenhava a borda dentro da mesa
   (.contorno-vez absoluta), mas .tela.mesa>*{position:relative}
   vencia a especificidade e a borda virava um item flexível
   sem altura no fim da tela — por isso ela não aparecia, e o
   som nem existia. Agora a borda é um nó fixo fora do #app,
   igual aos outros jogos. Se cartas/pinguins ainda estão
   animando, borda+som esperam a fila terminar (junto com o
   “Sua vez”, v56); redesenho não repete. */
var audioCtxVez=null;
function destravarAudioVez(){
 try{
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  if(!audioCtxVez)audioCtxVez=new AC();
  if(audioCtxVez.state==='suspended')audioCtxVez.resume();
 }catch(e){/* sem som neste navegador */}}
document.addEventListener('pointerdown',destravarAudioVez);
function tocarNotasDaVez(){
 if(!audioCtxVez||audioCtxVez.state!=='running')return;
 var t0=audioCtxVez.currentTime+0.02;
 [880,1318.5].forEach(function(freq,i){
  var osc=audioCtxVez.createOscillator();
  var gain=audioCtxVez.createGain();
  osc.type='sine';osc.frequency.value=freq;
  var start=t0+i*0.22;
  gain.gain.setValueAtTime(0.0001,start);
  gain.gain.exponentialRampToValueAtTime(0.18,start+0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001,start+0.35);
  osc.connect(gain);gain.connect(audioCtxVez.destination);
  osc.start(start);osc.stop(start+0.4);});}
function tocarSomDaVez(){
 try{if(navigator.vibrate)navigator.vibrate([90,70,90]);}
 catch(e){/* sem vibração */}
 try{
  destravarAudioVez();
  if(audioCtxVez&&audioCtxVez.state==='suspended'&&
     audioCtxVez.resume){
   var promessa=audioCtxVez.resume();
   if(promessa&&promessa.then)
    promessa.then(function(){tocarNotasDaVez();});}
  tocarNotasDaVez();
 }catch(e){/* som é bônus; a borda pisca mesmo assim */}}
function piscarBordaDaVez(){
 var el=document.getElementById('brilho-vez');
 if(!el){el=document.createElement('div');el.id='brilho-vez';
  el.className='brilho-vez';el.setAttribute('aria-hidden','true');
  document.body.appendChild(el);}
 el.classList.remove('brilhando');void el.offsetWidth;
 el.classList.add('brilhando');}
function tentarAvisoMinhaVez(){
 if(replayTesteAtivo())return; /* v80: aviso só no fim do replay */
 if(!ui.avisoVezPendenteChave)return;
 if(!ui.role||!ui.view||ui.view.phase!=='playing'||
    vezDaView(ui.view)!==ui.myId){
  if(ui.view&&ui.view.phase==='playing'&&
     vezDaView(ui.view)!==ui.myId)
   ui.avisoVezPendenteChave=null;
  return;}
 if(maoInicialAtiva()||animacaoPinguimRodando()||ui.animCartasAtiva||
    ui.animOponenteFila.length)return;
 ui.avisoVezPendenteChave=null;
 piscarBordaDaVez();tocarSomDaVez();}
function anunciarMinhaVez(chave){
 ui.avisoVezPendenteChave=chave;
 /* espera o refreshView terminar (detectar salva/perda e o
    render que dispara o voo das cartas) pra saber se há
    animação na frente do aviso */
 setTimeout(tentarAvisoMinhaVez,0);}
function vezDaView(v){
 if(!v||v.phase!=='playing')return null;
 if(v.pending&&v.pending.kind!=='drawAllPass')
  return v.pending.playerId;
 return v.currentId;}
function detectarContornoVez(antes,depois){
 if(!depois||depois.phase!=='playing'){
  ui.avisoVezPendenteChave=null;return;}
 var vez=vezDaView(depois),vezAntes=vezDaView(antes);
 if(!vez)return;
 if(vez!==ui.myId)ui.avisoVezPendenteChave=null;
 if(antes&&antes.phase==='playing'&&antes.round===depois.round&&
    vezAntes===vez)return;
 var chave=depois.round+':contorno:'+vez+':' +
  uidsCartas(depois.active&&depois.active.cards)+':' +
  (depois.pending?depois.pending.kind+':' +
   uidsCartas(depois.pending.cards):'-')+':' +
  depois.discard.length+':' +
  depois.players.map(function(p){return p.handCount;}).join(',');
 if(ui.contornoVez&&ui.contornoVez.chave===chave)return;
 if(vez===ui.myId)anunciarMinhaVez(chave);
 /* v73: durante o intervalo do salvou, nem o contorno da
    contagem acende junto — ele entra quando a cena termina */
 if(intervaloSalvaAtivo()||maoInicialAtiva()){
  ui.contornoVezPendente={playerId:vez,chave:chave};
  ui.contornoVez=null;
  if(ui.contornoVezTimer){clearTimeout(ui.contornoVezTimer);
   ui.contornoVezTimer=null;}
  return;}
 ativarContornoVez(vez,chave);}
function ativarContornoVez(vez,chave){
 var duracao=movimentoReduzido()?900:1600,agora=Date.now();
 ui.contornoVez={playerId:vez,chave:chave,inicio:agora,
  ate:agora+duracao,duracao:duracao};
 if(ui.contornoVezTimer)clearTimeout(ui.contornoVezTimer);
 ui.contornoVezTimer=setTimeout(function(){
  ui.contornoVezTimer=null;
  if(ui.contornoVez&&ui.contornoVez.chave===chave){
   ui.contornoVez=null;if(ui.view)render();}},duracao+60);}
function ativarContornoVezPendente(){
 var pend=ui.contornoVezPendente;
 if(!pend||maoInicialAtiva()||intervaloSalvaAtivo()||animacaoPinguimRodando()||
    replayTesteAtivo())return;
 ui.contornoVezPendente=null;
 if(!ui.view||ui.view.phase!=='playing'||
    vezDaView(ui.view)!==pend.playerId)return;
 ativarContornoVez(pend.playerId,pend.chave);
 if(ui.view)render();}
function contornoVezAtivo(playerId){
 return !maoInicialAtiva()&&!intervaloSalvaAtivo()&&!!(ui.contornoVez&&
  ui.contornoVez.playerId===playerId&&
  ui.contornoVez.ate>Date.now());}
function atrasoContornoVez(){
 return ui.contornoVez?Math.min(ui.contornoVez.duracao,
  Math.max(0,Date.now()-ui.contornoVez.inicio)):0;}
function agendarNovaRodadaAutomatica(atraso){
 /* v80: durante o replay do teste a nova rodada não entra no
    meio das cenas — finalizarReplayTeste agenda ao terminar */
 if(replayTesteAtivo())return;
 var v=ui.view;
 if(!v||v.phase!=='roundEnd')return;
 var chave=v.round+':'+v.roundLoserId;
 if(ui.novaRodadaTimer&&ui.novaRodadaChave===chave)return;
 if(ui.novaRodadaTimer)clearTimeout(ui.novaRodadaTimer);
 ui.novaRodadaChave=chave;
 ui.novaRodadaTimer=setTimeout(function(){
  ui.novaRodadaTimer=null;ui.novaRodadaChave=null;
  if(replayTesteAtivo())return; /* v80: fim do replay reagenda */
  if(!ui.view||ui.view.phase!=='roundEnd')return;
  if(ui.peer&&ui.peer.state&&ui.peer.joined){
   var r=ui.peer.doAction({type:'nextRound'});
   if(r&&r.ok)return;}
  /* ainda sincronizando/offline: tenta de novo, sem travar */
  agendarNovaRodadaAutomatica(1500);},Math.max(0,atraso||0));}
var toastTimer=null;
function esconderToast(){clearTimeout(toastTimer);toastTimer=null;
 $toast.classList.remove('show');}
function mostrarToast(ms){var dur=ms||4200;
 $toast.style.setProperty('--toast-ms',dur+'ms');
 $toast.classList.remove('show');void $toast.offsetWidth;
 $toast.classList.add('show');clearTimeout(toastTimer);
 toastTimer=setTimeout(esconderToast,dur);}
function toast(msg,ms){$toast.textContent=msg;mostrarToast(ms);}
function toastHtml(html,ms){$toast.innerHTML=html;mostrarToast(ms);}
$toast.addEventListener('click',esconderToast);
/* Atualização automática (v5, igual Sea Salt/Pipoca): ao abrir, ao
   voltar para a tela (no máximo 1x/min) e ao voltar ao início,
   busca o index.html sem cache e compara a versão publicada
   (?v=N) com a que está rodando. Mais nova: fora da partida
   (início/convite/sala de espera) recarrega uma vez já nela,
   preservando o #entrar= do QR; no meio da partida NÃO recarrega
   — avisa uma vez e ela entra na próxima abertura fora da
   partida. Anti-loop via sessionStorage. Sem internet: calado. */
var atualizacaoUltimaChecagem=0;
var atualizacaoAvisada=0;
function emPartidaRolando(){
 return !!(ui.role&&ui.view&&ui.view.phase!=='lobby');}
function verificarAtualizacao(forcar){
 if(ui.teste)return; /* v78: teste sem rede, nem checagem */
 var agora=Date.now();
 if(!forcar&&agora-atualizacaoUltimaChecagem<60000)return;
 if(typeof fetch!=='function')return;
 atualizacaoUltimaChecagem=agora;
 fetch('index.html?verificar='+agora,{cache:'no-store'})
  .then(function(r){return r&&r.ok?r.text():null;})
  .then(function(html){
   if(!html)return;
   var m=String(html).match(/app\.js\?v=(\d+)/)||
    String(html).match(/styles\.css\?v=(\d+)/);
   if(!m)return;
   var publicada=Number(m[1]);
   if(!(publicada>VERSAO_ATUAL))return;
   if(emPartidaRolando()){
    if(atualizacaoAvisada!==publicada){
     atualizacaoAvisada=publicada;
     toast('Há uma versão nova do jogo. Ela entra sozinha '+
      'na próxima abertura fora da partida.',6000);}
    return;}
   var tentada=null;
   try{tentada=sessionStorage.getItem('nanatoridori-atualizacao-tentada');}
   catch(e){/* sem sessionStorage: segue sem guardar */}
   if(tentada===String(publicada))return;
   try{sessionStorage.setItem('nanatoridori-atualizacao-tentada',
    String(publicada));}catch(e){/* ok */}
   location.replace(location.pathname+'?v='+publicada+location.hash);})
  .catch(function(){/* sem internet: segue na versão atual */});}
/* v99: continuidade visual das bordas — a meta theme-color
   (barra do navegador/Android) e o fundo do html acompanham a
   cor composta visível no topo: fundo da tela + escurecimento
   do modal/cena aberto, na ordem das camadas. Ao fechar,
   volta ao tom do fundo. No app instalado iOS, a status bar
   translúcida deixa o próprio gradiente aparecer atrás do
   relógio; o conteúdo segue protegido pelas safe areas. */
function corCompostaBorda(){
 var mesa=!!document.querySelector('.tela.mesa');
 var base=mesa?[223,240,184]:[233,240,182];
 if(document.body.classList.contains('vire-celular'))
  return '#dfe7a3';
 var camadas=['#modal.aberto','.descarte-frente.aberta',
  '#perda-pinguim.rodando','#salva-pinguim.rodando',
  '#perde-dois.rodando'];
 camadas.forEach(function(sel){
  var el=document.querySelector(sel);if(!el)return;
  var m=/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/
   .exec(getComputedStyle(el).backgroundColor||'');
  if(!m)return;
  var a=m[4]==null?1:parseFloat(m[4]);
  if(!(a>0))return;
  base=base.map(function(v,i){
   return Math.round((+m[i+1])*a+v*(1-a));});});
 return '#'+base.map(function(v){
  return v.toString(16).padStart(2,'0');}).join('');}
var temaBordaAgendado=false;
function sincronizarTemaBordas(){
 if(temaBordaAgendado)return;temaBordaAgendado=true;
 requestAnimationFrame(function(){
  temaBordaAgendado=false;
  var cor=corCompostaBorda();
  var meta=document.querySelector('meta[name="theme-color"]');
  if(meta&&meta.getAttribute('content')!==cor)
   meta.setAttribute('content',cor);
  document.documentElement.style.backgroundColor=cor;
  var faixa=document.getElementById('faixa-topo');
  if(faixa){faixa.style.backgroundColor=cor;
   faixa.style.backgroundImage=
    document.querySelector('.modal.aberto')?'none':'';}});}
if(typeof MutationObserver==='function')
 new MutationObserver(sincronizarTemaBordas).observe(
  document.body,{attributes:true,attributeFilter:['class'],
   subtree:true,childList:true});
document.addEventListener('visibilitychange',function(){
 if(!document.hidden)sincronizarTemaBordas();});
window.addEventListener('pageshow',sincronizarTemaBordas);
window.addEventListener('resize',sincronizarTemaBordas);
function openModal(html,classe){$modal.innerHTML='<div class="modal-caixa">'+html+'</div>';
 $modal.className='modal aberto '+(classe||'');sincronizarTemaBordas();}
function closeModal(){var v=$modal.querySelector('video.video-jogador-video');if(v)v.pause();
 if(document.activeElement&&document.activeElement.blur&&
  $modal.contains(document.activeElement))document.activeElement.blur();
 if(typeof stopScanner==='function')stopScanner();
 ui.videoAberto=false;if(ui.popupAnimTimer){clearInterval(ui.popupAnimTimer);ui.popupAnimTimer=null;}$modal.className='modal';$modal.innerHTML='';ui.qrAberto=false;
 if(ui.descarteAberto)fecharDescarte();}
function cartasImg(){return global.NANATORIDORI_CARTAS||{};}
function cartaHtml(card,opts){opts=opts||{};
 if(!card)return '<span class="carta verso-carta '+(opts.classe||'')+'" '+(opts.attrs||'')+
  (opts.style?' style="'+opts.style+'"':'')+'>'+
  '<img class="verso-oficial" src="'+cartasImg().verso+'" alt="Verso" draggable="false"></span>';
 return '<span class="carta '+(opts.classe||'')+'" '+(opts.attrs||'')+(opts.style?' style="'+opts.style+'"':'')+'>'+
  '<img src="'+cartasImg()[String(card.value)]+'" alt="Carta '+card.value+'" draggable="false"></span>';}
  /* ---------- nome e cor antes de entrar ---------- */
  function myName() {
    var el = document.getElementById('nome');
    var name = el ? el.value
      : (ui.nomeDigitado != null ? ui.nomeDigitado
          : (localStorage.getItem('nanatoridori-nome') || ''));
    return String(name || '').trim().slice(0, 30);
  }
  function saveName() {
    var n = myName();
    if (n) {
      try { localStorage.setItem('nanatoridori-nome', n); } catch (e) { /* ok */ }
    }
    return n;
  }
  function nomePreenchido(nome) {
    return !!String(nome != null ? nome : myName()).trim();
  }
  /* Sem nome, Criar/Entrar/Ler QR Code ficam cinza (aria-disabled,
     continuam tocáveis): tocar avisa "Preencha seu nome para entrar"
     uma vez e foca o campo do nome, sem executar a ação. */
  function avisarFaltaNome() {
    toast('Preencha seu nome para entrar');
    var aviso = document.getElementById('aviso-nome');
    if (aviso) {
      aviso.classList.remove('brilha');
      void aviso.offsetWidth;
      aviso.classList.add('brilha');
    }
    var campo = document.getElementById('nome');
    if (campo) {
      campo.classList.remove('pulsa');
      void campo.offsetWidth;
      campo.classList.add('pulsa');
      campo.focus();
    }
  }
  function attrsExigeNome() {
    return nomePreenchido() ? '' : ' aria-disabled="true" data-exige-nome';
  }
  function atualizarBotoesNome() {
    var ok = nomePreenchido();
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-exige-nome],' +
        '[data-action="criar"],[data-action="abrir-entrar"],' +
        '[data-action="ler-qr"],[data-action="aceitar-convite"]'),
      function (btn) {
        btn.classList.toggle('cinza-sem-nome', !ok);
        btn.classList.toggle('cinza', !ok);
        if (ok) {
          btn.removeAttribute('aria-disabled');
          btn.removeAttribute('data-exige-nome');
        } else {
          btn.setAttribute('aria-disabled', 'true');
          btn.setAttribute('data-exige-nome', '');
        }
      });
    var aviso = document.getElementById('aviso-nome');
    if (aviso) aviso.classList.toggle('oculta', ok);
    atualizarBotaoEntrarCodigo();
  }
  function codigoCompleto(texto) {
    return !!normalizeRoomCode(texto);
  }
  function atualizarBotaoEntrarCodigo() {
    var btn = document.querySelector('[data-action="entrar-com-codigo"]');
    if (!btn) return;
    /* Entrar só habilita com o código completo (e nome preenchido);
       cinza continua tocável pra pulsar o campo (prévia v76).
       v78: o código de teste abre a configuração dele, com os
       nomes editáveis lá dentro — não depende do nome da inicial */
    var teste = ehCodigoTeste(ui.codigoDigitado);
    var ok = codigoCompleto(ui.codigoDigitado) &&
      (nomePreenchido() || teste);
    btn.disabled = false;
    btn.classList.toggle('cinza', !ok);
    btn.classList.toggle('cinza-sem-nome', !nomePreenchido() && !teste);
    if (ok) btn.removeAttribute('aria-disabled');
    else btn.setAttribute('aria-disabled', 'true');
  }
  /* v76/v77: Entrar numa sala abre popup na frente (prévia
     preview-entrar-popup-interativo aprovada), fundo apagado/
     borrado, alinhado no topo pro teclado não cobrir (v77);
     não expande mais na inicial. Mesmo modal único:
     popup, câmera, busca e resultados se substituem, sem
     empilhar véus; cancelar volta ao popup com o código. */
  function pulsarCodigo() {
    var codigo = document.getElementById('codigo');
    if (!codigo) return;
    codigo.classList.remove('pulsa');
    void codigo.offsetWidth;
    codigo.classList.add('pulsa');
    codigo.focus();
  }
  function abrirPopupEntrar() {
    openModal('<h2>Entrar numa sala</h2>' +
      '<input id="codigo" maxlength="3" autocapitalize="characters" ' +
      'autocomplete="off" placeholder="ABC" aria-label="Código de 3 letras" ' +
      'value="' + esc(ui.codigoDigitado) + '">' +
      '<button class="btn-grande entrar" id="btn-entrar-codigo" ' +
      'data-action="entrar-com-codigo">Entrar</button>' +
      '<button class="btn-grande qr" data-action="ler-qr">Ler QR Code</button>' +
      '<button class="btn-grande cancelar-popup" ' +
      'data-action="cancelar-popup-entrar">Cancelar</button>',
      'entrar-popup');
    ligarCampoCodigo();
    atualizarBotaoEntrarCodigo();
    var codigo = document.getElementById('codigo');
    if (codigo) codigo.focus();
  }
  /* cor que vale ao criar/entrar: a escolhida manualmente, senão o
     padrão do nome, senão azul */
  function corParaEntrar() {
    if (ui.corInicialManual && corValida(ui.corInicial)) {
      return ui.corInicial;
    }
    return DEFAULT_PLAYER_COLORS[normalizePlayerName(myName())] || 'aguia';
  }
  function colorDotHtml(p, view) {
    var info = playerColorInfo(p.color);
    if (view && p.id === view.youId) {
      return '<button type="button" class="cor-bolinha tocavel" ' +
        'style="background-color:' + info.hex +
        '" data-action="escolher-cor" aria-label="Sua cor: ' +
        esc(info.name) + '. Toque para trocar" title="Sua cor: ' +
        esc(info.name) + ' — toque para trocar"></button>';
    }
    return '<span class="cor-bolinha" style="background-color:' +
      info.hex + '" title="' + esc(p.name) + ': ' + esc(info.name) +
      '"></span>';
  }
  function openColorPicker() {
    var emJogo = !!(ui.view && ui.role);
    var atualId;
    if (emJogo) {
      var me = ui.view.players.filter(function (p) {
        return p.id === ui.view.youId;
      })[0];
      atualId = me ? corMigrada(me.color) : corParaEntrar();
    } else atualId = corParaEntrar();
    var opcoes = PLAYER_COLORS.map(function (c) {
      var atual = c.id === atualId;
      var dono = emJogo ? ui.view.players.filter(function (p) {
        return corMigrada(p.color) === c.id && p.id !== ui.view.youId;
      })[0] : null;
      return '<button type="button" class="personagem-opcao' +
        (atual ? ' atual' : '') + '" data-action="' +
        (emJogo ? 'trocar-cor' : 'cor-inicial') + '" data-cor="' + c.id +
        '" style="--cor-personagem:' + c.hex + '" aria-label="' +
        esc(c.name) + ', ' + esc(c.cor) + (atual ? ' (seu personagem)' :
          dono ? ' (de ' + esc(dono.name) + ', trocar)' : '') + '">' +
        '<span class="personagem-circulo"><span class="personagem-recorte">' + aveHtml(c.id, 'personagem-ave') + '</span>' +
        '<span class="personagem-check" aria-hidden="true">✓</span></span>' +
        '<span class="personagem-nome">' + esc(c.name) + '</span>' +
        '<span class="personagem-cor">' + esc(c.cor) +
        (dono ? ' · ' + esc(dono.name) : '') + '</span></button>';
    }).join('');
    openModal('<div class="personagem-popup"><h2>Seu personagem</h2>' +
      '<div class="personagem-grade">' + opcoes + '</div>' +
      '<button class="botao fantasma personagem-fechar" ' +
      'data-action="fechar-personagem">Fechar</button></div>',
      'personagem-modal');
    ligarAnimacaoPopup();
  }
  function selecionarPersonagem(el, cor) {
    document.querySelectorAll('.personagem-opcao').forEach(function (o) {
      o.classList.toggle('atual', o.getAttribute('data-cor') === cor);
      var circ = o.querySelector('.personagem-circulo');
      if (circ && o !== el) circ.classList.remove('pulso-personagem');
    });
    pulsoPersonagem(el.querySelector('.personagem-circulo'));
    tocarSprite(el.querySelector('.ave-wrap'));
  }

  /* ---------- QR: mostrar e ler ---------- */
  function drawQr(canvas, text) {
    var qr = null;
    ['M', 'L'].forEach(function (level) {
      if (qr) return;
      try {
        var q = global.qrcode(0, level);
        q.addData(text);
        q.make();
        qr = q;
      } catch (e) { /* tenta correção menor */ }
    });
    if (!qr) throw new Error('Código grande demais para QR Code.');
    var count = qr.getModuleCount();
    var quiet = 4;
    var scale = Math.max(3, Math.floor(440 / (count + quiet * 2)));
    var size = (count + quiet * 2) * scale;
    canvas.width = size; canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale,
            scale, scale);
        }
      }
    }
  }
  function showQr(text) {
    var canvas = document.getElementById('qr-canvas');
    if (canvas) {
      try { drawQr(canvas, text); }
      catch (e) { canvas.style.display = 'none'; toast(e.message); }
    }
  }
  function stopScanner() {
    ui.scannerCancelado = true;
    if (!ui.scanner) return;
    clearInterval(ui.scanner.timer);
    ui.scanner.stream.getTracks().forEach(function (t) { t.stop(); });
    ui.scanner = null;
  }
  function openScanner(onResult, onCancel) {
    ui.scannerCancelado = false;
    openModal('<h2>Ler QR Code</h2>' +
      '<p class="legenda">Aponte a câmera para o QR Code no outro ' +
      'dispositivo.</p>' +
      '<video id="scanner-video" class="scanner" playsinline muted>' +
      '</video>' +
      '<button class="botao secundario" ' +
      'data-action="scanner-cancelar">Cancelar</button>', 'ler-qr');
    var video = document.getElementById('scanner-video');
    var cancelBtn = $modal.querySelector(
      '[data-action="scanner-cancelar"]');
    cancelBtn.addEventListener('click', function () {
      stopScanner(); onCancel();
    });
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      openModal('<h2>Câmera indisponível</h2><p class="legenda">Este ' +
        'navegador não liberou a câmera. Entre com o código de 3 ' +
        'letras.</p>' +
        '<button class="botao" id="scanner-voltar">Voltar</button>', 'ler-qr');
      document.getElementById('scanner-voltar')
        .addEventListener('click', onCancel);
      return;
    }
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } }, audio: false
    }).then(function (stream) {
      if (ui.scannerCancelado) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        return;
      }
      video.srcObject = stream;
      video.play();
      var canvas = document.createElement('canvas');
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      var timer = setInterval(function () {
        if (video.readyState < 2 || !video.videoWidth) return;
        var escala = Math.min(1, 1280 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * escala);
        canvas.height = Math.round(video.videoHeight * escala);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var found = global.jsQR
          ? global.jsQR(img.data, img.width, img.height) : null;
        var texto = found && found.data ? found.data.trim() : '';
        if (/entrar=[0-9]+\./.test(texto)) {
          stopScanner();
          onResult(texto);
        }
      }, 220);
      ui.scanner = { stream: stream, timer: timer };
    }).catch(function () {
      if (ui.scannerCancelado) return;
      openModal('<h2>Câmera não liberada</h2><p class="legenda">Não ' +
        'consegui usar a câmera (permissão negada ou indisponível). ' +
        'Sem problema: entre com o código de 3 letras.</p>' +
        '<button class="botao" id="scanner-voltar">Voltar</button>', 'ler-qr');
      document.getElementById('scanner-voltar')
        .addEventListener('click', onCancel);
    });
  }

function presenceMap() {
    var map = {};
    /* v78: no teste todo mundo está neste aparelho */
    if (ui.teste && ui.state) {
      ui.state.players.forEach(function (p) { map[p.id] = true; });
      return map;
    }
    if (ui.myId) map[ui.myId] = true;
    if (ui.peer) {
      var now = Date.now();
      Object.keys(ui.peer.presence).forEach(function (id) {
        var p = ui.peer.presence[id];
        if (!p.offline && now - p.last < 15000) map[id] = true;
      });
    }
    return map;
  }
function refreshView(cause){
 if(ui.peer&&ui.peer.state&&ui.myId&&findPlayer(ui.peer.state,ui.myId)){
  var viewAnterior=ui.view;
  ui.state=ui.peer.state;
  ui.view=viewFor(ui.state,ui.myId,presenceMap());
  /* v82: só ação ao vivo desdobra a mão inicial;
     snapshot/reconexão/restauração não repetem */
  if(cause&&cause.kind==='action')
   detectarMaoInicial(viewAnterior,ui.view);
  detectarBandoDescarte(viewAnterior,ui.view);
  detectarAnimacoesOponente(viewAnterior,ui.view);
  /* v92: partida nova (lobby->rodada 1) ou volta ao lobby
     zera as chaves anti-repetição das cenas de pinguim */
  if(viewAnterior&&((viewAnterior.phase==='lobby'&&
      ui.view.phase==='playing'&&ui.view.round===1)||
     (viewAnterior.phase!=='lobby'&&ui.view.phase==='lobby'))){
   ui.salvaPinguimChaves={};ui.salvaPinguimChave=null;
   ui.perdaPinguimChave=null;}
  /* salva antes do contorno: o intervalo v73 já vale quando o
     aviso da próxima vez é detectado, e ele espera a cena.
     Snapshot de reconexão não dispara cenas do que passou. */
  if(!cause||cause.kind==='action'){
   detectarSalvaPinguim(viewAnterior,ui.view);
   detectarPerdaPinguim(viewAnterior,ui.view);}
  detectarContornoVez(viewAnterior,ui.view);
  /* v59: se outra pessoa tocar Nova partida enquanto ESTE
     aparelho ainda está nas animações dos pinguins, o estado já
     vira lobby, mas a tela do código da sala não surge junto:
     segura a mesa do fim até a fila inteira terminar. */
  if(viewAnterior&&ui.view.phase==='lobby'&&
     (viewAnterior.phase==='matchEnd'||viewAnterior.phase==='roundEnd')&&
     animacaoPinguimRodando()){
   ui.viewFimSegurada=viewAnterior;
   if(ui.conviteAberto){ui.conviteAberto=false;closeModal();}
  }else if(ui.view.phase!=='lobby')ui.viewFimSegurada=null;
  if(animacaoPinguimRodando()&&ui.conviteAberto&&
     (ui.viewFimSegurada||ui.view.phase==='matchEnd')){
   ui.conviteAberto=false;closeModal();}
  /* partida restaurada/snapshot já em roundEnd (sem animação):
     a nova rodada também começa sozinha, rapidinho */
  if(ui.view.phase==='roundEnd'&&!animacaoPinguimRodando())
     agendarNovaRodadaAutomatica(700);
  if(ui.view&&ui.view.you){var max=ui.view.you.hand.length;
   ui.selecionadas=ui.selecionadas.filter(function(i){return i<max;});}}}
/* v75: marca nesta aba/sessão que a pessoa ESTAVA numa sala.
   Recarregar/reabrir a mesma aba (ou o aparelho matar e restaurar
   a página) retoma a partida salva sozinho no carregamento;
   sair da sala/voltar ao início/começar outra entrada apaga a
   marca, então abrir o jogo de propósito segue caindo no início
   com o botão "Continuar partida salva" (escolha preservada). */
function marcarSessaoEmPartida(){try{
 sessionStorage.setItem('nanatoridori-em-partida','1');}catch(e){}}
function limparSessaoEmPartida(){try{
 sessionStorage.removeItem('nanatoridori-em-partida');}catch(e){}}
function sessaoEmPartida(){try{
 return sessionStorage.getItem('nanatoridori-em-partida')==='1';
 }catch(e){return false;}}
function persistGame() {
    /* v78: teste nunca salva nem contamina a partida salva real */
    if (ui.teste) return;
    if (!ui.peer || !ui.peer.state || !ui.peer.joined || !ui.relay) return;
    try {
      localStorage.setItem('nanatoridori-partida-v1', JSON.stringify({
        state: sanitizeState(ui.peer.state),
        myId: ui.myId,
        peerId: ui.relay.peerId,
        secret: bytesToB64url(ui.relay.secret),
        brokerIndex: ui.relay.brokerIndex,
        roomCode: ui.relay.roomCode || null,
        roomCodeTs: ui.relay.roomCodeTs || 0,
        name: ui.peer.name,
        seq: ui.peer.seq, ts: Date.now()
      }));
      marcarSessaoEmPartida();
    } catch (e) { /* armazenamento cheio/indisponível */ }
  }
function savedGame(){try{var raw=localStorage.getItem('nanatoridori-partida-v1');
 if(!raw)return null;var s=JSON.parse(raw);
 if(!s||!s.secret||!s.state||!s.myId||!s.state.players||
  !s.state.players.length)return null;s.state=sanitizeState(s.state);return s;
 }catch(e){return null;}}
function apagarPartidaSalva(){try{localStorage.removeItem('nanatoridori-partida-v1');}catch(e){}}
function onPeerChange(state, cause) {
    ui.state = state;
    if (ui.relay && ui.relay.joining && cause.kind === 'snapshot') {
      decidirEntrada();
    }
    refreshView(cause);
    if (cause.kind === 'action' && cause.action &&
        cause.action.type === 'addPlayer' && cause.actor !== ui.myId) {
      var np = findPlayer(state, cause.actor);
      if (np) toastHtml(nomeCorHtml(np.name, np.color) +
        ' entrou na sala!');
    }
    persistGame();
    if (ui.view) render();
  }

/* v50: jogar, recolher/descartar o anterior e guardar/descartar
   a comprada valem na hora ao soltar as cartas (sem o antigo
   tempo provisório); comprar/passar também continua imediato. */
function doAction(action) {
    /* v80: no replay do teste, nenhuma ação entra antes de
       terminar de mostrar o que os outros fizeram */
    if (replayTesteAtivo()) return false;
    /* v73: intervalo do salvou (3+ pessoas, rodada seguindo) —
       nenhuma ação da partida entra junto com a animação */
    if (maoInicialAtiva() && action &&
        (action.type === 'play' || action.type === 'pass' ||
         action.type === 'insert' ||
         action.type === 'discardPending')) return false;
    if (intervaloSalvaAtivo() && action &&
        (action.type === 'play' || action.type === 'pass' ||
         action.type === 'insert' ||
         action.type === 'discardPending')) return false;
    if (!ui.peer || !ui.peer.state || !ui.peer.joined) {
      toast('Ainda sincronizando com a sala…');
      return false;
    }
    var result = ui.peer.doAction(action);
    if (!result.ok) { toast(result.error); return false; }
    refreshView();
    render();
    return true;
  }
  /* ---------- transporte das mensagens (MQTT criptografado) ---------- */
  function statusConexaoAtual() {
    if (!ui.role || !ui.relay) return null;
    if (ui.relayStatus === 'conectado') {
      return { cls: 'ok', texto: 'Conectado' };
    }
    if (ui.relayStatus === 'falhou') {
      return { cls: 'ruim', texto: 'Sem conexão' };
    }
    return { cls: 'tentando', texto: 'Reconectando…' };
  }
  function atualizarBolinhaStatus() {
    var el = document.getElementById('status-bolinha');
    if (!el) return;
    var st = statusConexaoAtual();
    if (!st) {
      el.className = 'status-bolinha oculta';
      el.setAttribute('aria-label', '');
      return;
    }
    el.className = 'status-bolinha ' + st.cls;
    el.setAttribute('aria-label', 'Conexão: ' + st.texto);
    el.title = st.texto;
  }
  function setRelayStatus(status) {
    if (ui.relayStatus === status) { atualizarBolinhaStatus(); return; }
    ui.relayStatus = status;
    atualizarBolinhaStatus();
    if (status === 'falhou' && ui.relay && ui.relay.joining) {
      openModal('<h2>Não consegui conectar</h2>' +
        '<p class="legenda">Confira a internet deste dispositivo — ' +
        'continuo tentando de novo sozinho. Se não entrar, confira o ' +
        'código com quem está na sala.</p>' +
        '<button class="botao fantasma" ' +
        'data-action="cancelar-entrada-servidor">Cancelar</button>','momento');
    }
    if (ui.role && ui.view) render();
  }

  /* Conecta no servidor preferido; quem cria pode cair para os
     próximos da lista (onlyPreferred=false). Quem entra usa só o
     servidor do convite, com reconexão automática. */
  function connectMqtt(preferredIndex, onlyPreferred, callbacks) {
    var order = [preferredIndex];
    if (!onlyPreferred) {
      BROKERS.forEach(function (_, i) {
        if (i !== preferredIndex) order.push(i);
      });
    }
    var controller = {
      client: null, brokerIndex: preferredIndex, connected: false,
      publish: function (topic, payload, opts) {
        if (controller.client) {
          try {
            controller.client.publish(topic, payload,
              opts || { qos: 1 });
          } catch (e) { /* reconexão cuida */ }
        }
      },
      close: function () {
        controller.closedByUs = true;
        clearTimeout(controller.retryTimer);
        if (controller.client) {
          try { controller.client.end(true); }
          catch (e) { /* já fechado */ }
        }
      }
    };
    var attemptPos = 0;
    /* v75: ao retornar (tela desbloqueada, aba de volta, internet
       voltou), não espera o reconnectPeriod nem o timer de nova
       tentativa: reconecta já. forcar=true também derruba uma
       conexão que parece viva mas morreu em segundo plano
       (socket meio-aberto: connected continua true e nada chega);
       a fila de publicações do MQTT e o seqGuard preservam o que
       estava pendente, sem duplicar. */
    controller.kick = function (forcar) {
      if (controller.closedByUs) return false;
      if (controller.retryTimer) {
        clearTimeout(controller.retryTimer);
        controller.retryTimer = null;
        attemptPos = 0;
        attempt();
        return true;
      }
      if (!controller.client) return false;
      if (controller.everConnected) {
        if (controller.connected && !forcar) return false;
        var agora = Date.now();
        if (agora - (controller.kickAt || 0) < 2000) return false;
        controller.kickAt = agora;
        controller.connected = false;
        setRelayStatus('reconectando');
        try {
          if (!controller.client.reconnect) return false;
          controller.client.reconnect();
        } catch (e) { return false; }
        return true;
      }
      /* nunca conectou: tentativa em andamento segue; se o tempo
         dela já passou (timer congelado em segundo plano), força
         o failover agora em vez de esperar o timer acordar */
      if (Date.now() - (controller.attemptStartedAt || 0) > 9000 &&
          controller.forceFailover) {
        controller.forceFailover();
        return true;
      }
      return false;
    };
    function attempt() {
      if (controller.closedByUs) return;
      controller.retryTimer = null;
      controller.attemptStartedAt = Date.now();
      var idx = order[attemptPos];
      controller.brokerIndex = idx;
      setRelayStatus(controller.hadFailure && onlyPreferred ? 'falhou'
        : attemptPos === 0 && !controller.everConnected
          ? 'conectando' : 'reconectando');
      var client = global.mqtt.connect(BROKERS[idx], {
        clientId: 'nanatoridori-' + randomHex(8),
        clean: true, keepalive: 30, connectTimeout: 8000,
        reconnectPeriod: 0, resubscribe: true,
        protocolVersion: 4 // MQTT 3.1.1: mais compatível nos brokers
      });
      controller.client = client;
      var settled = false;
      var timer = setTimeout(function () { failover(); }, 9000);
      function failover() {
        if (settled || controller.closedByUs) return;
        settled = true;
        clearTimeout(timer);
        try { client.end(true); } catch (e) { /* ok */ }
        attemptPos++;
        if (attemptPos < order.length) attempt();
        else {
          controller.hadFailure = true;
          setRelayStatus('falhou');
          controller.retryTimer = setTimeout(function () {
            attemptPos = 0; attempt(); }, 6000);
        }
      }
      controller.forceFailover = failover;
      client.on('connect', function () {
        if (controller.closedByUs) return;
        settled = true;
        clearTimeout(timer);
        controller.connected = true;
        controller.everConnected = true;
        controller.brokerIndex = idx;
        client.options.reconnectPeriod = 3000;
        setRelayStatus('conectado');
        callbacks.onConnect(controller);
      });
      client.on('reconnect', function () {
        setRelayStatus('reconectando');
      });
      client.on('close', function () {
        controller.connected = false;
        if (!controller.everConnected) failover();
        else if (!controller.closedByUs) setRelayStatus('reconectando');
      });
      client.on('error', function () {
        if (!controller.everConnected) failover();
      });
      client.on('message', function (topic, payload) {
        callbacks.onMessage(topic, payload.toString());
      });
    }
    attempt();
    return controller;
  }

  function relaySend(to, message) {
    var relay = ui.relay;
    if (!relay || !relay.mqtt || !relay.topics || !relay.key) return;
    if (message.type === 'presenca' && !relay.mqtt.connected) return;
    var from = relay.peerId + '/' + relay.session;
    var seq = ++relay.seq;
    relay.sendQueue = relay.sendQueue.then(function () {
      return encryptEnvelope(relay.key, from, to, seq, message);
    }).then(function (text) {
      relay.mqtt.publish(relay.topics.sala, text);
    }).catch(function () { /* próxima mensagem tenta de novo */ });
  }
  function relayReceive(topic, text) {
    var relay = ui.relay;
    if (!relay) return;
    relay.recvQueue = relay.recvQueue.then(function () {
      return decryptEnvelope(relay.key, text);
    }).then(function (env) {
      if (!env || ui.relay !== relay) return;
      var fromPeer = String(env.from).split('/')[0];
      if (fromPeer === relay.peerId) return; // eco da própria mensagem
      if (!relay.seqGuard.accept(env.from, env.seq)) return; // duplicada
      var msg = env.message || {};
      if (topic !== relay.topics.sala || msg.proto !== PROTO) {
        var agora = Date.now();
        if (agora - (relay.incompatibleToastAt || 0) > 20000) {
          relay.incompatibleToastAt = agora;
          toast('Alguém está numa versão antiga do jogo. Peça para ' +
            'recarregar a página — todos precisam estar na mesma ' +
            'versão.');
        }
        return;
      }
      if (env.to !== 'todos' && env.to !== relay.peerId) return;
      if (ui.peer) ui.peer.receive(fromPeer, msg);
    }).catch(function () { /* mensagem inválida: descarta */ });
  }
  function stopRelay() {
    if (!ui.relay) return;
    clearInterval(ui.relay.pingTimer);
    clearInterval(ui.relay.checkTimer);
    clearInterval(ui.relay.joinTimer);
    clearInterval(ui.relay.codeTimer);
    clearInterval(ui.relay.codeFastTimer);
    if (ui.relay.mqtt) ui.relay.mqtt.close();
    ui.relay = null;
    ui.relayStatus = null;
    atualizarBolinhaStatus();
  }
  function newRelay(secret, brokerIndex, onlyBroker) {
    return {
      secret: secret, brokerIndex: brokerIndex, onlyBroker: onlyBroker,
      topics: null, key: null, mqtt: null, seq: 0,
      session: randomHex(6), sendQueue: Promise.resolve(),
      recvQueue: Promise.resolve(), seqGuard: makeSeqGuard(),
      peerId: null, roomCode: null, roomCodeTs: 0, codeTopic: null,
      codePronto: true,
      pingTimer: null, checkTimer: null, joinTimer: null,
      codeTimer: null, codeFastTimer: null, codeFastUntil: 0,
      joining: null, presenceSig: '', incompatibleToastAt: 0
    };
  }
  function prepareRelay(relay) {
    return Promise.resolve().then(function () {
      return Promise.all([deriveTopics(relay.secret),
        importRoomKey(relay.secret)]);
    }).then(function (parts) {
      relay.topics = parts[0];
      relay.key = parts[1];
      return relay.roomCode ? roomCodeTopic(relay.roomCode)
        : Promise.resolve(null);
    }).then(function (topic) {
      relay.codeTopic = topic;
      /* id estável deste aparelho nesta sala (mesmo lugar ao voltar) */
      var storageKey = 'nanatoridori-aparelho-' + relay.topics.room;
      relay.peerId = null;
      try { relay.peerId = localStorage.getItem(storageKey); }
      catch (e) { /* ok */ }
      if (!relay.peerId) {
        relay.peerId = 'j' + randomHex(8);
        try { localStorage.setItem(storageKey, relay.peerId); }
        catch (e) { /* ok */ }
      }
    });
  }
  /* Qualquer par que já entrou guarda o convite (cifrado com o código)
     retido no servidor, para quem digitar o código curto encontrar a
     sala. Republicado a cada conexão e a cada minuto por quem estiver
     presente — o código não morre com a sala viva. */
  function publishRoomCode(relay) {
    if (!relay || !relay.mqtt || !relay.mqtt.connected ||
        !relay.roomCode || ehCodigoTeste(relay.roomCode) ||
        !relay.codeTopic || !relay.codePronto) return;
    if (!ui.peer || !ui.peer.joined) return;
    var brokerIndex = relay.brokerIndex;
    var code = relay.roomCode, topic = relay.codeTopic;
    var nomes = ui.peer.state ? ui.peer.state.players.map(function (p) {
      return p.name;
    }) : [];
    var cores = ui.peer.state ? ui.peer.state.players.map(function (p) {
      return p.color;
    }) : [];
    encryptInviteForCode(code, encodeInvite(relay.secret, brokerIndex),
      { ts: Date.now(), nomes: nomes, cores: cores,
        fase: ui.peer.state ? ui.peer.state.phase : null })
      .then(function (payload) {
        if (ui.relay === relay && relay.mqtt && relay.mqtt.connected &&
            relay.brokerIndex === brokerIndex &&
            relay.roomCode === code && relay.codeTopic === topic) {
          relay.mqtt.publish(topic, payload, { qos: 1, retain: true });
        }
      }).catch(function () { /* daqui a um minuto republica */ });
  }
  /* Republicação frequente do código nos primeiros instantes (criar/
     entrar/reconectar/abrir o convite): a cada 4s por 1 minuto,
     depois volta ao ritmo calmo de 50s. */
  function republicarCodigoComFrequencia(relay, duracaoMs) {
    if (!relay) return;
    relay.codeFastUntil = Math.max(relay.codeFastUntil || 0,
      Date.now() + (duracaoMs || 60000));
    publishRoomCode(relay);
    if (relay.codeFastTimer) return;
    relay.codeFastTimer = setInterval(function () {
      if (ui.relay !== relay || Date.now() > relay.codeFastUntil) {
        clearInterval(relay.codeFastTimer);
        relay.codeFastTimer = null;
        return;
      }
      publishRoomCode(relay);
    }, 4000);
  }
  function publishCodeRevoked(relay, oldCode, oldTopic, ts) {
    if (!relay || !relay.mqtt || !relay.mqtt.connected || !oldTopic) {
      return;
    }
    encryptInviteForCode(oldCode, null, { ts: ts, revogado: true })
      .then(function (payload) {
        if (relay.mqtt && relay.mqtt.connected) {
          relay.mqtt.publish(oldTopic, payload,
            { qos: 1, retain: true });
        }
      }).catch(function () { /* o código novo já está valendo */ });
  }
  /* Adota um código para esta sala (sorteado, trocado pela ↻ ou
     aprendido de outro par). Vale o mais recente; ninguém cai. */
  function aplicarCodigoSala(code, ts, origem) {
    var relay = ui.relay;
    code = normalizeRoomCode(code);
    if (!relay || !code || ehCodigoTeste(code)) return false;
    ts = ts || 0;
    if (relay.roomCode === code) {
      if (ts > relay.roomCodeTs) relay.roomCodeTs = ts;
      return false;
    }
    if (relay.roomCode && ts < relay.roomCodeTs) return false;
    if (relay.roomCode && ts === relay.roomCodeTs &&
        code > relay.roomCode) return false;
    var oldCode = relay.roomCode, oldTopic = relay.codeTopic;
    relay.roomCode = code;
    relay.roomCodeTs = ts;
    relay.codePronto = true;
    roomCodeTopic(code).then(function (topic) {
      if (ui.relay !== relay || relay.roomCode !== code) return;
      relay.codeTopic = topic;
      if (origem === 'local' && oldCode && oldTopic) {
        publishCodeRevoked(relay, oldCode, oldTopic, ts);
      }
      publishRoomCode(relay);
      persistGame();
      if (ui.view) render();
      if (ui.conviteAberto) refreshInvite();
    });
    persistGame();
    if (ui.view) render();
    return true;
  }
  function clearRoomCode(relay) {
    if (!relay || !relay.mqtt || !relay.mqtt.connected ||
        !relay.codeTopic) return;
    try {
      relay.mqtt.publish(relay.codeTopic, '', { qos: 1, retain: true });
    } catch (e) { /* sala acabando de qualquer jeito */ }
  }
  function setupPeer(relay, name) {
    ui.peer = makePeer({
      peerId: relay.peerId,
      myId: relay.peerId,
      name: name,
      send: function (to, msg) { relaySend(to, msg); },
      onChange: onPeerChange,
      onPresence: function () {
        var sig = JSON.stringify(presenceMap());
        if (sig !== relay.presenceSig) {
          relay.presenceSig = sig;
          refreshView();
          if (ui.view) render();
        }
      },
      onIncompatible: function () { /* tratado em relayReceive */ },
      getRoomCode: function () {
        return ui.relay && ui.relay.roomCode
          ? { code: ui.relay.roomCode, ts: ui.relay.roomCodeTs } : null;
      },
      onRoomCode: function (code, ts) {
        aplicarCodigoSala(code, ts, 'par');
      }
    });
    return ui.peer;
  }
  function connectRelay(relay) {
    relay.mqtt = connectMqtt(relay.brokerIndex, relay.onlyBroker, {
      onConnect: function (controller) {
        relay.brokerIndex = controller.brokerIndex;
        controller.client.subscribe(relay.topics.sala, { qos: 1 });
        publishRoomCode(relay);
        republicarCodigoComFrequencia(relay);
        if (ui.peer) {
          ui.peer.announcePresence();
          ui.peer.requestSync(true); // pega ações que perdeu fora
        }
        persistGame();
        if (ui.view) render();
      },
      onMessage: function (topic, text) { relayReceive(topic, text); }
    });
    clearInterval(relay.pingTimer);
    clearInterval(relay.checkTimer);
    clearInterval(relay.codeTimer);
    relay.codeTimer = setInterval(function () {
      publishRoomCode(relay);
    }, 50000);
    /* presença: heartbeat a cada 5s; quem some por 15s aparece
       desconectado (sem sair da partida) */
    relay.pingTimer = setInterval(function () {
      if (ui.peer && ui.peer.joined) {
        ui.peer.announcePresence();
        ui.peer.checkSync(); // ficou para trás? pede snapshot de novo
      }
    }, 5000);
    relay.checkTimer = setInterval(function () {
      var sig = JSON.stringify(presenceMap());
      if (sig !== relay.presenceSig) {
        relay.presenceSig = sig;
        refreshView();
        if (ui.view) render();
      }
    }, 5000);
  }
  function startRelay(secret, brokerIndex, onlyBroker, name, roomCode,
      roomCodeTs) {
    stopRelay();
    var relay = newRelay(secret, brokerIndex, onlyBroker);
    /* v78: partida salva antiga com o código de teste fica sem
       código (a ↻ gera um de verdade); XXX não é sala real */
    relay.roomCode = ehCodigoTeste(roomCode)
      ? null : normalizeRoomCode(roomCode);
    relay.roomCodeTs = roomCodeTs || 0;
    ui.relay = relay;
    setRelayStatus('conectando');
    return prepareRelay(relay).then(function () {
      if (ui.relay !== relay) throw new Error('cancelado');
      setupPeer(relay, name);
      return relay;
    });
  }

  /* Tira o #entrar=... da barra de endereço depois de usar o convite,
     para recarregar a página não tentar entrar de novo. */
  function limparHashConvite() {
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) { /* ok */ }
  }
  /* Mantém a tela acesa durante a partida onde o navegador permite. */
  function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      ui.wakeLock = lock;
    }).catch(function () { /* sem suporte/permissão: segue sem */ });
  }
  /* v75 — regra permanente de reconexão ao retornar: minimizar,
     bloquear a tela, trocar de aba, perder a conexão ou voltar
     do bfcache restabelece tudo sozinho, sem recarregar na mão.
     Já existia: reconnectPeriod do MQTT, onConnect anunciando
     presença + pedindo snapshot, snapshot só com seq maior,
     presença com seq, checkSync no heartbeat e partida salva.
     Faltava o gatilho do retorno: timers congelam em segundo
     plano e o socket pode morrer calado (connected=true sem
     chegar nada), então ao voltar: reconecta já (forçando se
     ficou escondido/offline), anuncia presença, pede quem está
     aí e o snapshot oficial (seq maior; empate divergente tem
     desempate determinístico no makePeer), com retry curto
     enquanto instável, e redesenha do estado atual. Só mexe em
     transporte/sync/render idempotente: regras, PROTO, fila
     única de animações e o intervalo do salvou (v73) intactos —
     cena de pinguim em andamento NÃO é reiniciada nem encerrada
     na mão (o timer dela dispara ao voltar e a fila segue na
     ordem; chaves de animação impedem duplicar), voo segurado
     atrás do intervalo continua segurado e o aviso da vez só
     entra quando a fila liberar, como antes. */
  var ultimoRetornoEm = 0, retornoRetryTimer = null;
  function agendarRetryRetorno(relay) {
    clearTimeout(retornoRetryTimer);
    var tentativas = 0;
    function passo() {
      retornoRetryTimer = setTimeout(function () {
        if (ui.relay !== relay || !ui.peer) return;
        if (relay.mqtt && relay.mqtt.connected) {
          ui.peer.announcePresence();
          ui.peer.requestSync(true);
        } else if (relay.mqtt && relay.mqtt.kick) {
          relay.mqtt.kick(false);
        }
        if (++tentativas < 3) passo();
      }, 2500);
    }
    passo();
  }
  function aoRetornar(motivo, forcarKick) {
    var agora = Date.now();
    /* visibility+focus+pageshow disparam juntos no mesmo retorno */
    if (motivo !== 'online' && agora - ultimoRetornoEm < 800) return;
    ultimoRetornoEm = agora;
    if (ui.role) requestWakeLock();
    /* v78: no teste, retornar só restaura a tela local (sem
       rede, sem reconectar, sem checar atualização) */
    if (ui.teste) {
      ui.escondidoEm = 0; ui.ficouOffline = false;
      /* v80: no meio do replay, retornar só redesenha o passo
         atual — refreshView pularia pro estado final e
         dispararia os detectores por cima das cenas */
      if (replayTesteAtivo()) {
        if (ui.view) render();
        processarFilaPinguins();
        return;
      }
      refreshView();
      if (ui.view) render();
      processarFilaPinguins();
      ativarContornoVezPendente();
      tentarAvisoMinhaVez();
      return;
    }
    verificarAtualizacao(false); /* fora de partida; dentro, só avisa */
    var relay = ui.relay;
    if (!relay || !ui.peer) return;
    /* entrando na sala e voltou: o prazo de 20s não pode estourar
       pelo tempo congelado em segundo plano */
    if (relay.joining) relay.joining.since = agora;
    var escondidoMs = ui.escondidoEm ? agora - ui.escondidoEm : 0;
    ui.escondidoEm = 0;
    var precisaKick = !!forcarKick || ui.ficouOffline ||
      escondidoMs > 15000 || !relay.mqtt || !relay.mqtt.connected;
    ui.ficouOffline = false;
    var kickou = precisaKick && relay.mqtt && relay.mqtt.kick
      ? relay.mqtt.kick(!!forcarKick || escondidoMs > 15000) : false;
    if (!kickou && relay.mqtt && relay.mqtt.connected) {
      ui.peer.announcePresence();
      ui.peer.askPresence();
      ui.peer.requestSync(true); /* estado oficial mais novo */
    }
    /* se kickou, o onConnect já anuncia + pede snapshot; o retry
       cobre snapshot/presença perdidos enquanto instável */
    agendarRetryRetorno(relay);
    refreshView();
    if (ui.view) render();
    processarFilaPinguins(); /* idempotente: ativo/esperando não duplica */
    ativarContornoVezPendente();
    tentarAvisoMinhaVez();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') {
      ui.escondidoEm = Date.now();
      persistGame(); /* estado mais novo guardado antes de congelar */
      return;
    }
    aoRetornar('visivel');
  });
  addEventListener('pagehide', function () {
    ui.escondidoEm = Date.now();
    persistGame();
  });
  addEventListener('pageshow', function (ev) {
    /* bfcache: socket e timers ficaram congelados — força reconectar */
    if (ev && ev.persisted) aoRetornar('bfcache', true);
    else if (ui.role) aoRetornar('pageshow');
  });
  addEventListener('focus', function () { aoRetornar('foco'); });
  addEventListener('online', function () { aoRetornar('online', true); });
  addEventListener('offline', function () {
    if (ui.teste) return; /* v78: teste não usa rede */
    ui.ficouOffline = true;
    if (ui.role) setRelayStatus('reconectando');
  });

  /* ---------- criar sala / entrar / continuar ---------- */
  function criarSala() {
    if (ui.criandoSala) return;
    var name = saveName();
    if (!name) { avisarFaltaNome(); return; }
    ui.criandoSala = true;
    limparSessaoEmPartida();
    renderHome();
    ui.pendingInvite = null;
    limparHashConvite();
    var secret = randomBytes(16);
    startRelay(secret, 0, false, name, randomRoomCode(), Date.now())
      .then(function (relay) {
        if (ui.relay !== relay) return;
        relay.codePronto = false; // confere se o código está livre
        ui.role = 'peer';
        ui.myId = relay.peerId;
        ui.ultimoEventoSeq = -1;
        var seedBytes = randomBytes(16), seed = [];
        for (var si = 0; si < 4; si++) {
          seed.push((seedBytes[si * 4] * 16777216 +
            seedBytes[si * 4 + 1] * 65536 + seedBytes[si * 4 + 2] * 256 +
            seedBytes[si * 4 + 3]) >>> 0);
        }
        ui.peer.setGenesis(createGame(name, seed, relay.peerId,
          corParaEntrar()));
        connectRelay(relay);
        conferirCodigoLivre(relay, 0);
        persistGame();
        requestWakeLock();
        ui.criandoSala = false;
        render();
      }).catch(function () {
        ui.criandoSala = false;
        setRelayStatus('falhou');
        toast('Não consegui criar a sala neste navegador. ' +
          'Confira a internet e tente de novo.');
        renderHome();
      });
  }
  function continuarSalva() {
    ui.pendingInvite = null;
    limparHashConvite();
    var saved = savedGame();
    if (!saved) { toast('Nenhuma partida salva.'); return; }
    var name = saveName() || saved.name || 'Jogador';
    var secret = b64urlToBytes(saved.secret);
    startRelay(secret, saved.brokerIndex || 0, true, name,
        saved.roomCode, saved.roomCodeTs || 0)
      .then(function (relay) {
        if (ui.relay !== relay) return;
        ui.role = 'peer';
        ui.myId = saved.myId;
        ui.peer.myId = saved.myId;
        ui.ultimoEventoSeq = -1;
        ui.peer.setGenesis(saved.state);
        connectRelay(relay);
        persistGame();
        requestWakeLock();
        render();
        toast('Partida restaurada.',3000);
      }).catch(function () {
        setRelayStatus('falhou');
        toast('Não consegui retomar a partida neste navegador.');
        renderHome();
      });
  }
  function entrarNaSala(invite, codigoDigitado) {
    if (ui.relay && ui.relay.joining && ui.relay.secret && invite.secret &&
        bytesToB64url(ui.relay.secret) ===
          bytesToB64url(invite.secret)) return;
    var name = saveName();
    if (!name) { avisarFaltaNome(); return; }
    /* entrada explícita manda: mesmo com partida salva de outra sala,
       entra nesta; a salva só é substituída depois de entrar de fato */
    ui.pendingInvite = null;
    limparHashConvite();
    limparSessaoEmPartida(); /* entrada nova manda; concluir marca */
    var destino = entryDestination(savedGame(), invite);
    startRelay(invite.secret, invite.brokerIndex, true, name,
        codigoDigitado || null, codigoDigitado ? Date.now() : 0)
      .then(function (relay) {
        if (ui.relay !== relay) return;
        relay.joining = { name: name, color: corParaEntrar(),
          since: Date.now(), probing: false, destino: destino,
          inviteText: encodeInvite(invite.secret, invite.brokerIndex) };
        ui.ultimoEventoSeq = -1;
        openModal('<h2>Entrando na sala…</h2>' +
          '<p class="legenda">Pedindo a partida a quem já está na ' +
          'sala. Mantenha esta página aberta.</p>' +
          '<button class="botao fantasma" ' +
          'data-action="cancelar-entrada-servidor">Cancelar</button>','momento');
        connectRelay(relay);
        relay.joinTimer = setInterval(function () {
          if (ui.relay !== relay || !relay.joining) {
            clearInterval(relay.joinTimer);
            return;
          }
          if (ui.peer && !relay.joining.probing) {
            ui.peer.requestSync(true);
          }
          if (Date.now() - relay.joining.since > 20000) {
            clearInterval(relay.joinTimer);
            relay.joining = null;
            stopRelay();
            ui.peer = null; ui.role = null; ui.view = null;
            ui.myId = null;
            openModal('<h2>Ninguém respondeu</h2>' +
              '<p class="legenda">Não achei ninguém nesta sala. ' +
              'Confira o código e se quem está jogando está com a ' +
              'página aberta.' +
              (savedGame()
                ? ' Sua partida salva continua guardada neste ' +
                  'dispositivo.'
                : '') + '</p>' +
              '<button class="botao" data-action="voltar-inicio">' +
              'Voltar ao início</button>','momento');
          }
        }, 2500);
      }).catch(function () {
        openModal('<h2>Não deu para entrar</h2><p class="legenda">Não ' +
          'consegui preparar a conexão neste navegador.</p>' +
          '<button class="botao" data-action="voltar-inicio">' +
          'Voltar ao início</button>','momento');
      });
  }
  function concluirEntrada() {
    ui.pendingInvite = null;
    limparHashConvite();
    var relay = ui.relay;
    if (relay) {
      relay.joining = null;
      clearInterval(relay.joinTimer);
    }
    ui.role = 'peer';
    ui.peer.joined = true;
    ui.peer.announcePresence();
    republicarCodigoComFrequencia(relay);
    closeModal();
    requestWakeLock();
    toast('Você entrou na sala!');
    refreshView();
    persistGame();
    render();
  }
  function falharEntrada(message) {
    limparSessaoEmPartida();
    stopRelay();
    ui.peer = null; ui.role = null; ui.view = null; ui.myId = null;
    ui.state = null;
    openModal('<h2>Não deu para entrar</h2><p class="legenda">' +
      esc(message) + '</p>' +
      '<button class="botao" data-action="voltar-inicio">' +
      'Voltar ao início</button>','momento');
  }
  /* Com o snapshot na mão, decide: retomar o lugar, assumir o nome que
     estava desconectado, entrar como jogador novo ou recusar. */
  function decidirEntrada() {
    var relay = ui.relay;
    if (!relay || !relay.joining || relay.joining.probing) return;
    if (!relay.joining.settled) {
      if (!relay.joining.settleTimer) {
        relay.joining.settleTimer = setTimeout(function () {
          if (ui.relay !== relay || !relay.joining) return;
          relay.joining.settled = true;
          decidirEntrada();
        }, 600);
      }
      return;
    }
    var joining = relay.joining;
    if (joining.inviteText &&
        bytesToB64url(decodeInvite(joining.inviteText).secret) !==
          bytesToB64url(relay.secret)) {
      falharEntrada('Esse convite não é da sala que você pediu. ' +
        'Confira o código e tente de novo.');
      return;
    }
    var plan = planJoin(ui.peer.state, relay.peerId, joining.name);
    if (plan.kind === 'error') { falharEntrada(plan.message); return; }
    if (plan.kind === 'resume') {
      ui.myId = plan.playerId;
      ui.peer.myId = plan.playerId;
      concluirEntrada();
      return;
    }
    if (plan.kind === 'claim') {
      joining.probing = true;
      ui.peer.askPresence();
      setTimeout(function () {
        if (ui.relay !== relay || !relay.joining) return;
        var p = ui.peer.presence[plan.playerId];
        if (p && !p.offline && Date.now() - p.last < 10000 &&
            p.peer !== relay.peerId) {
          falharEntrada('Já há um jogador chamado ' + joining.name +
            ' conectado na sala. Escolha outro nome e entre de novo.');
          return;
        }
        ui.myId = plan.playerId;
        ui.peer.myId = plan.playerId;
        concluirEntrada();
      }, 1300);
      return;
    }
    ui.myId = relay.peerId;
    ui.peer.myId = relay.peerId;
    var result = ui.peer.doAction({ type: 'addPlayer',
      player: { id: relay.peerId, name: joining.name,
        color: joining.color || null } });
    if (!result.ok) { falharEntrada(result.error); return; }
    concluirEntrada();
  }
  function inviteQrText() {
    if (!ui.relay || !ui.relay.secret) return '';
    return inviteUrl(location.href, ui.relay.secret,
      ui.relay.brokerIndex);
  }
  function joinedPlayersHtml() {
    if (!ui.view || !ui.view.players) return '';
    var chips = ui.view.players.map(function (p) {
      var infoChip=playerColorInfo(p.color);
      return '<span class="chip-entrou' + (p.connected ? '' : ' fora') +
        '"><span class="chip-avatar" style="--cor-personagem:' +
        infoChip.hex + '">' + aveHtml(infoChip.id, 'chip-ave') +
        '</span>' + nomeDeHtml(p, true) +
        (p.star ? ' <span class="estrela">★</span>' : '') +
        (p.id === ui.view.youId ? ' (você)' : '') +
        (p.connected ? '' : ' · desconectado') + '</span>';
    }).join('');
    return '<div class="quem-entrou"><p class="quem-entrou-titulo">' +
      'Quem já entrou: ' + ui.view.players.length + '</p>' +
      '<div class="chips-entrou">' + chips + '</div></div>';
  }
  /* Bloco do convite: código grande com ↻, quem já entrou, selo da
     Escalada e o QR Code (só quando toca em Mostrar QR Code). */
  function inviteBlockHtml() {
    var code = ui.relay && ui.relay.roomCode;
    return (code
        ? '<div class="codigo-sala-destaque"><span>Código da sala</span>' +
          '<div class="codigo-sala-linha"><strong>' + esc(code) +
          '</strong>' +
          '<button type="button" class="atualizar-codigo" ' +
          'data-action="atualizar-codigo" ' +
          'aria-label="Atualizar o código da sala" ' +
          'title="Atualizar o código da sala">↻</button></div></div>'
        : '') +
      joinedPlayersHtml() +
      '<div class="convite-acoes">' +
      '<button class="botao secundario mostrar-qr" ' +
      'data-action="alternar-qr" aria-expanded="' +
      (ui.qrAberto ? 'true' : 'false') + '">' +
      (ui.qrAberto ? 'Esconder QR Code' : 'Mostrar QR Code') +
      '</button></div>' +
      (ui.qrAberto ? '<canvas id="qr-canvas" class="qr"></canvas>' : '');
  }
  function refreshInvite() {
    if (ui.conviteAberto && $modal.classList.contains('aberto')) {
      openInviteModal(true);
    } else {
      render();
    }
    if (ui.qrAberto) showQr(inviteQrText());
  }
  function openInviteModal(manter) {
    if (ui.teste) return; /* v78: teste sem convite/código/QR */
    /* v59: código da sala não aparece durante as animações dos
       pinguins do fim da partida (nem pelo botão Convite). */
    if (animacaoPinguimRodando() &&
        (ui.viewFimSegurada || (ui.view && ui.view.phase === 'matchEnd'))) {
      ui.conviteAberto = false;
      return;
    }
    if (!manter) ui.qrAberto = false;
    ui.conviteAberto = true;
    if (!manter) republicarCodigoComFrequencia(ui.relay, 30000);
    openModal('<h2>Convite para a sala</h2>' +
      (ui.relayStatus === 'conectado' ? ''
        : '<p class="legenda">Conectando… quem digitar o código entra ' +
          'assim que conectar.</p>') +
      inviteBlockHtml() +
      '<button class="botao fantasma" data-action="fechar-modal">' +
      'Fechar</button>', 'convite');
    if (ui.qrAberto) showQr(inviteQrText());
  }
  function acceptInvite(text, codigoDigitado) {
    var invite;
    try { invite = decodeInvite(text); }
    catch (e) { toast(e.message); return; }
    limparHashConvite();
    if (!saveName()) {
      /* sem nome ainda: tela do nome, com o convite guardado */
      ui.pendingInvite = encodeInvite(invite.secret, invite.brokerIndex);
      closeModal();
      render();
      return;
    }
    ui.pendingInvite = null;
    entrarNaSala(invite, codigoDigitado);
  }

  /* Procura salas pelo código curto nos servidores conhecidos, em
     paralelo, e junta os candidatos (colisão de 3 letras pode ter
     duas salas; quem entra escolhe pelos nomes). */
  var codeLookup = null;
  function cancelCodeLookup() {
    if (!codeLookup) return;
    codeLookup.cancelled = true;
    codeLookup.clients.forEach(function (c) {
      try { c.end(true); } catch (e) { /* ok */ }
    });
    codeLookup = null;
  }
  function findCodeCandidates(code, maxMs) {
    return roomCodeTopic(code).then(function (topic) {
      return new Promise(function (resolve) {
        if (!global.mqtt) return resolve({ revogado: false, salas: [] });
        var lookup = { cancelled: false, clients: [] };
        codeLookup = lookup;
        var candidatos = [], done = false, graceTimer = null;
        function finish() {
          if (done) return;
          done = true;
          clearTimeout(timer);
          clearTimeout(graceTimer);
          lookup.clients.forEach(function (c) {
            try { c.end(true); } catch (e) { /* ok */ }
          });
          if (codeLookup === lookup) codeLookup = null;
          resolve(lookup.cancelled ? 'cancelado'
            : chooseCodeCandidates(candidatos));
        }
        var timer = setTimeout(finish, maxMs || 15000);
        BROKERS.forEach(function (url) {
          var client;
          try {
            client = global.mqtt.connect(url, {
              clientId: 'nanatoridori-codigo-' + randomHex(8),
              clean: true, keepalive: 30, connectTimeout: 8000,
              reconnectPeriod: 0, protocolVersion: 4
            });
          } catch (e) { return; }
          lookup.clients.push(client);
          client.on('connect', function () {
            client.subscribe(topic, { qos: 1 });
          });
          client.on('message', function (t, payload) {
            if (t !== topic || done) return;
            var text = payload.toString();
            if (!text) return; // retido limpo (sala encerrada)
            decryptInviteWithCode(code, text).then(function (found) {
              if (!found || done) return;
              candidatos.push(found);
              if (!graceTimer) graceTimer = setTimeout(finish, 2500);
            });
          });
          client.on('error', function () { /* outro servidor responde */ });
        });
        if (!lookup.clients.length) finish();
      });
    });
  }
  /* Antes de adotar um código sorteado/trocado, confere se já há outra
     sala viva com ele; se houver, sorteia outro. Servidor inacessível
     não trava: adota e publica mesmo assim. */
  function conferirCodigoLivre(relay, tentativas) {
    var code = relay.roomCode;
    if (!code) { relay.codePronto = true; return; }
    findCodeCandidates(code, 3000).then(function (resultado) {
      if (ui.relay !== relay || relay.roomCode !== code) return;
      var meuSegredo = bytesToB64url(relay.secret);
      var ocupada = resultado && resultado.salas && resultado.salas.some(
        function (sala) {
          var segredo = null;
          try {
            segredo = bytesToB64url(decodeInvite(sala.invite).secret);
          } catch (e) { /* convite inválido não ocupa */ }
          return segredo && segredo !== meuSegredo &&
            Date.now() - (sala.ts || 0) < 10 * 60 * 1000;
        });
      if (ocupada && tentativas < 6) {
        aplicarCodigoSala(randomRoomCode(), Date.now(), 'local');
        relay.codePronto = false;
        conferirCodigoLivre(relay, tentativas + 1);
        return;
      }
      relay.codePronto = true;
      republicarCodigoComFrequencia(relay);
      if (ui.view) render();
    }).catch(function () {
      if (ui.relay === relay) {
        relay.codePronto = true;
        republicarCodigoComFrequencia(relay);
      }
    });
  }
  function gerarNovoCodigo() {
    var relay = ui.relay;
    if (!relay || !ui.peer || !ui.peer.joined) return;
    var novo = randomRoomCode();
    while (novo === relay.roomCode) novo = randomRoomCode();
    var ts = Date.now();
    aplicarCodigoSala(novo, ts, 'local');
    relay.codePronto = false;
    ui.peer.announceRoomCode(novo, ts);
    conferirCodigoLivre(relay, 0);
    toast('Código novo da sala: ' + novo);
    refreshInvite();
  }
  function enterByCode(rawCode) {
    var code = normalizeRoomCode(rawCode);
    /* v78: XXX abre a configuração do teste aqui mesmo, antes
       de qualquer busca na rede e sem gravar nome/configuração */
    if (ehCodigoTeste(code)) { abrirConfigTeste(); return; }
    if (!nomePreenchido()) {
      if ($modal.classList.contains('aberto')) {
        toast('Preencha seu nome para entrar');
      } else {
        avisarFaltaNome();
      }
      return;
    }
    if (!code) {
      toast('O código tem 3 letras. Confira e tente de novo.');
      return;
    }
    saveName();
    /* código recém-criado pode levar segundos para aparecer no
       servidor: repete a busca por até ~18s, cancelável */
    var busca = { cancelada: false };
    ui.buscaCodigo = busca;
    var limite = Date.now() + 18000;
    var tentativa = 0;
    function mostrarProcurando() {
      openModal('<h2>Procurando a sala…</h2>' +
        '<p class="legenda">Código <strong>' + esc(code) + '</strong>. ' +
        (tentativa === 0
          ? 'Um instante.'
          : 'Ainda procurando — se o código acabou de ser criado, ' +
            'ele pode levar alguns segundos para funcionar.') + '</p>' +
        '<button class="botao fantasma" ' +
        'data-action="cancelar-busca-codigo">Cancelar</button>','momento');
    }
    function tentar() {
      if (busca.cancelada) return;
      mostrarProcurando();
      tentativa++;
      findCodeCandidates(code, 6000).then(function (resultado) {
        if (busca.cancelada || resultado === 'cancelado') return;
        if (!resultado.revogado && !resultado.salas.length &&
            Date.now() < limite) {
          setTimeout(tentar, 800);
          return;
        }
        resolverBuscaCodigo(code, resultado);
      }).catch(function () {
        if (busca.cancelada) return;
        if (Date.now() < limite) { setTimeout(tentar, 800); return; }
        toast('Não achei sala com esse código. Confira as letras e ' +
          'tente de novo.');
        closeModal();
      });
    }
    tentar();
  }
  function resolverBuscaCodigo(code, resultado) {
    if (resultado.revogado) {
      openModal('<h2>Esse código foi trocado</h2>' +
        '<p class="legenda">Quem está na sala gerou um código novo e ' +
        'o <strong>' + esc(code) + '</strong> não vale mais. Peça o ' +
        'código novo a quem está jogando.</p>' +
        '<button class="botao" data-action="entrar-sala">' +
        'Tentar de novo</button>' +
        '<button class="botao fantasma" data-action="cancelar-entrada">' +
        'Cancelar</button>','momento');
      return;
    }
    if (!resultado.salas.length) {
      openModal('<h2>Não achei a sala</h2>' +
        '<p class="legenda">Não achei sala com esse código. Confira ' +
        'as letras e tente de novo — ou peça a quem está na sala ' +
        'para tocar na setinha ↻ ao lado do código e mandar o ' +
        'código novo.' +
        (savedGame()
          ? ' Sua partida salva continua guardada neste dispositivo.'
          : '') + '</p>' +
        '<button class="botao" data-action="entrar-sala">' +
        'Tentar de novo</button>' +
        '<button class="botao fantasma" data-action="cancelar-entrada">' +
        'Cancelar</button>','momento');
      return;
    }
    if (resultado.salas.length > 1) {
      ui.codigoCandidatos = { code: code, salas: resultado.salas };
      var opcoes = resultado.salas.map(function (sala, i) {
        var nomes = sala.nomes && sala.nomes.length
          ? sala.nomes.join(', ') : 'jogadores sem nome no convite';
        var avatares = (sala.cores || []).map(function (cor) {
          var info = playerColorInfo(cor);
          return '<span class="opcao-sala-avatar" ' +
            'style="--cor-personagem:' + info.hex + '">' +
            aveHtml(info.id, 'opcao-sala-ave') + '</span>';
        }).join('');
        return '<button class="botao grande opcao-sala" ' +
          'data-action="escolher-sala-codigo" data-id="' + i + '">' +
          (avatares ? '<span class="opcao-sala-avatares">' + avatares +
            '</span>' : '') +
          '<span>Sala de ' + esc(nomes) +
          (sala.fase && sala.fase !== 'lobby' ? ' (jogando)' : '') +
          '</span></button>';
      }).join('');
      openModal('<h2>Tem mais de uma sala com esse código</h2>' +
        '<p class="legenda">Confira quem já está na sua sala e toque ' +
        'nela:</p>' + opcoes +
        '<button class="botao fantasma" data-action="cancelar-entrada">' +
        'Cancelar</button>','momento');
      return;
    }
    acceptInvite(resultado.salas[0].invite, code);
  }

function voltarAoInicio(){
 if(ui.teste){sairDoTeste();return;} /* v78: sem tocar no real */
 limparSessaoEmPartida();
 cancelCodeLookup();
 if(ui.buscaCodigo)ui.buscaCodigo.cancelada=true;
 stopRelay();
 ui.role=null;ui.view=null;ui.myId=null;ui.state=null;ui.peer=null;
 ui.avisoVezPendenteChave=null;ui.contornoVez=null;ui.viewFimSegurada=null;
 ui.pendingInvite=null;ui.inicioAberto=null;ui.codigoDigitado='';
 ui.selecionadas=[];ui.qrAberto=false;
 ui.ultimoEventoSeq=-1;ui.criandoSala=false;
 limparHashConvite();closeModal();renderHome();
 verificarAtualizacao(true);}
/* v93 (11.01 aprovado): confirmação em placa madeira para
   apagar a partida salva e sair da sala. Cancelar volta sem
   efeito (reabrindo o menu, se veio dele); confirmar executa
   exatamente a ação de antes. */
function confirmarAcao(titulo, texto, rotulo, acao) {
  ui.confirmacaoPendente = acao;
  ui.confirmacaoDoMenu = $modal.classList.contains('menu-logo');
  openModal('<h2>' + titulo + '</h2><p class="legenda">' + texto +
    '</p><button class="botao confirmar-sim" ' +
    'data-action="confirmar-acao">' + rotulo + '</button>' +
    '<button class="botao fantasma confirmar-nao" ' +
    'data-action="cancelar-confirmacao">Cancelar</button>',
    'momento confirmacao');
}
function sairDaSala() {
    /* v78: sair do teste não anuncia, não apaga partida salva
       nem limpa código/sessão reais — só volta à inicial */
    if (ui.teste) { sairDoTeste(); return; }
       var relay = ui.relay;
    var view = ui.view;
    var outrosPresentes = view && view.players.some(function (p) {
      return p.id !== ui.myId && p.connected;
    });
    if (ui.peer && ui.peer.joined && view && view.phase === 'lobby') {
      if (view.players.length > 1) {
        ui.peer.doAction({ type: 'removePlayer', targetId: ui.myId });
      }
      apagarPartidaSalva();
    }
    if (ui.peer) ui.peer.announceLeave();
    if (!outrosPresentes) clearRoomCode(relay);
    openModal('<h2>Saindo…</h2><p class="legenda">Um instante.</p>','momento saindo');
    setTimeout(function () {
      voltarAoInicio();
      toast('Você saiu da sala. Os outros continuam jogando.');
    }, relay && relay.mqtt && relay.mqtt.connected ? 600 : 50);
  }
/* ---------- v78: sala de teste secreta (XXX) ----------
   Só aparece digitando XXX em Entrar numa sala: nenhum botão
   novo na inicial nem na mesa real. Configura 2 a 6 jogadores
   com nomes editáveis e joga neste aparelho com o motor real,
   trocando de tela pelo botãozinho repartido nas cores no
   topo da mesa (v81: cada toque vai direto pro próximo
   usuário, em ciclo, sem popup). Sem MQTT/rede, sem
   convite/QR, sem salvar partida e sem tocar na partida
   salva/configurações reais:
   ui.relay fica null, persistGame/verificarAtualizacao têm
   guarda do teste e sair volta à inicial sem resíduo. */
function botaoCoresTesteHtml(){
 if(!ui.teste||!ui.view)return '';
 var segmentos=ui.view.players.map(function(p){
  return '<span class="'+(p.id===ui.myId?'atual':'')+
   '" style="background:'+playerColorInfo(p.color).hex+'"></span>';
 }).join('');
 return '<button type="button" class="teste-cores-btn" '+
  'data-action="teste-proxima-tela" aria-label="Trocar de tela">'+
  '<span class="teste-cores-segmentos">'+
  segmentos+'</span></button>';}
function vezAtualTesteId(v){
 if(!v)return null;
 if(v.phase==='playing')return vezDaView(v);
 if(v.phase==='roundEnd')return v.roundLoserId;
 return null;}
function abrirConfigTeste(){
 if(ui.role||ui.relay||ui.teste)return;
 if(!ui.testeConfig){
  var nomes=[myName()||'Jogador 1'];
  for(var i=2;i<=MAX_JOGADORES;i++)nomes.push('Jogador '+i);
  ui.testeConfig={quantidade:2,nomes:nomes};}
 renderConfigTeste();}
function renderConfigTeste(){
 var cfg=ui.testeConfig;if(!cfg)return;
 var cores=coresDosNomesTeste(cfg.nomes.slice(0,cfg.quantidade),
  corParaEntrar());
 var qtds='';
 for(var q=2;q<=MAX_JOGADORES;q++)qtds+='<button type="button" class="'+
  (q===cfg.quantidade?'on':'')+'" data-action="teste-qtd" data-qtd="'+
  q+'" aria-pressed="'+(q===cfg.quantidade?'true':'false')+'">'+q+
  '</button>';
 var linhas='';
 for(var i=0;i<cfg.quantidade;i++)linhas+='<div class="teste-nome-linha">'+
  '<span class="teste-cor-dot" id="teste-cor-'+i+'" style="background:'+
  playerColorInfo(cores[i]).hex+'"></span>'+
  '<input data-teste-nome="'+i+'" maxlength="30" autocomplete="off" '+
  'value="'+esc(cfg.nomes[i]||'')+'" placeholder="Jogador '+(i+1)+
  '" aria-label="Nome do jogador '+(i+1)+'"></div>';
 openModal('<h2>Sala teste</h2>'+
  '<div class="teste-qtd" role="group" aria-label="Jogadores">'+
  qtds+'</div>'+linhas+
  '<button class="btn-grande entrar" data-action="teste-comecar">'+
  'Começar teste</button>'+
  '<button class="btn-grande cancelar-popup" '+
  'data-action="teste-cancelar-config">Cancelar</button>',
  'entrar-popup teste-config');
 ligarConfigTeste();}
function lerNomesConfigTeste(){
 var cfg=ui.testeConfig;if(!cfg)return;
 Array.prototype.forEach.call(
  document.querySelectorAll('[data-teste-nome]'),function(campo){
   cfg.nomes[+campo.getAttribute('data-teste-nome')]=campo.value;});}
function ligarConfigTeste(){
 Array.prototype.forEach.call(
  document.querySelectorAll('[data-teste-nome]'),function(campo){
   campo.addEventListener('input',function(){
    lerNomesConfigTeste();
    var cfg=ui.testeConfig;
    var cores=coresDosNomesTeste(cfg.nomes.slice(0,cfg.quantidade),
     corParaEntrar());
    cores.forEach(function(cor,i){
     var dot=document.getElementById('teste-cor-'+i);
     if(dot)dot.style.background=playerColorInfo(cor).hex;});});});}
function limparChavesAnimacao(){
 cancelarMaoInicial();
 ui.salvaPinguimChaves={};ui.salvaPinguimChave=null;
 ui.perdaPinguimChave=null;ui.bandoDescarteChave=null;
 ui.animOponenteChaves={};}
/* "Par" local do teste: mesma forma do makePeer que a interface
   usa (state/joined/doAction com cópia validada + onPeerChange,
   pra animações/contorno/nova rodada automática seguirem o
   caminho real), mas sem transmitir nada pra ninguém. */
function peerLocalTeste(state){
 return {state:state,joined:true,presence:{},myId:ui.myId,name:'',
  seq:function(){return this.state?this.state.seq:-1;},
  doAction:function(action){
   var trial=cloneJson(this.state);
   var result=applyAction(trial,ui.myId,action);
   if(!result.ok)return result;
   trial.seq=this.state.seq+1;
   this.state=trial;ui.state=trial;
   /* v80: guarda o retrato pra replay nas outras telas; quem
      está vendo agora já viu esta ação ao vivo */
   if(ui.teste){
    ui.teste.historico.push(cloneJson(trial));
    ui.teste.visto[ui.myId]=trial.seq;
    ui.teste.historico=podarHistoricoTeste(
     ui.teste.historico,ui.teste.visto);}
   onPeerChange(trial,{kind:'action',actor:ui.myId,action:action});
   return result;},
  announceLeave:function(){},announcePresence:function(){},
  askPresence:function(){},requestSync:function(){return false;},
  checkSync:function(){return false;}};}
function comecarTeste(){
 if(ui.role||ui.relay||ui.teste||!ui.testeConfig)return;
 lerNomesConfigTeste();
 var cfg=ui.testeConfig;
 var seedBytes=randomBytes(16),seed=[];
 for(var si=0;si<4;si++)seed.push((seedBytes[si*4]*16777216+
  seedBytes[si*4+1]*65536+seedBytes[si*4+2]*256+
  seedBytes[si*4+3])>>>0);
 var state=criarEstadoTeste(cfg.nomes.slice(0,cfg.quantidade),seed,
  corParaEntrar());
 /* guarda as chaves anti-repetição das animações reais e
    devolve na saída: o teste não suprime cena da partida real
    nem é suprimido por ela */
 ui.teste={avisosVez:{},historico:[cloneJson(state)],visto:{},
  replay:null,antes:{
  salvaPinguimChaves:Object.assign({},ui.salvaPinguimChaves),
  salvaPinguimChave:ui.salvaPinguimChave,
  perdaPinguimChave:ui.perdaPinguimChave,
  bandoDescarteChave:ui.bandoDescarteChave,
  animOponenteChaves:Object.assign({},ui.animOponenteChaves),
  ultimoEventoSeq:ui.ultimoEventoSeq}};
 limparChavesAnimacao();
 /* v80: nenhuma tela deve nada do início — replay só do que
    acontecer daqui pra frente enquanto ela não for vista */
 state.players.forEach(function(p){
  ui.teste.visto[p.id]=state.seq;});
 ui.testeConfig=null;
 ui.role='teste';ui.relay=null;ui.relayStatus=null;
 ui.state=state;
 /* abre já na tela de quem começa, pra jogar na hora; o
    botãozinho de cores troca pras outras telas */
 ui.myId=currentPlayer(state).id;
 ui.peer=peerLocalTeste(state);
 ui.view=viewFor(state,ui.myId,presenceMap());
 ui.selecionadas=[];ui.codigoDigitado='';
 ui.quemContagemId=null;ui.quemContagemAte=0;
 ui.contornoVez=null;ui.contornoVezPendente=null;
 ui.avisoVezPendenteChave=null;ui.viewFimSegurada=null;
 ui.compradaAnimChave=null;ui.qrAberto=false;ui.conviteAberto=false;
 closeModal();esconderToast();requestWakeLock();
 iniciarMaoInicial('teste-inicio:'+state.seq+':'+ui.myId+':'+uidsCartas(ui.view.you.hand));
 render();
 var chaveAviso=state.seq+':'+ui.myId;
 ui.teste.avisosVez[chaveAviso]=true;
 anunciarMinhaVez('teste:'+chaveAviso);}
/* v81: tocar no botãozinho de cores troca direto pro próximo
   usuário, em ciclo (2 alterna; 3–6 avança um por toque e
   volta ao início) — sem popup. É o mesmo trocarTelaTeste da
   escolha antiga, então o replay do que aquela tela não viu,
   o cancelamento ao trocar no meio e o aviso da vez só no fim
   seguem exatamente como na v80. */
function trocarProximaTelaTeste(){
 if(!ui.teste||!ui.state)return;
 var id=proximaTelaTeste(ui.state.players,ui.myId);
 if(id)trocarTelaTeste(id);}
/* Cena de pinguim em andamento/na fila muda de perspectiva
   junto: "Você..." só na tela de quem salvou/perdeu, nome nas
   outras — sem reiniciar a animação nem a fila/intervalo. */
function ajustarFrasePinguim(idEl,info,fraseEu,fraseOutro,classeNome){
 var el=document.getElementById(idEl);
 if(!el||!info||!el.classList.contains('rodando'))return;
 var frase=el.querySelector('.salva-frase,.perda-frase');
 if(!frase)return;
 frase.textContent=info.eu?fraseEu:fraseOutro;
 var nome=el.querySelector('.'+classeNome);
 if(info.eu){if(nome)nome.remove();return;}
 if(!nome){nome=document.createElement('div');
  nome.className=classeNome;el.insertBefore(nome,frase);}
 nome.textContent=info.nome;
 nome.style.color=playerColorInfo(info.cor,true).texto;}
function atualizarEuPinguins(){
 var infos=[];
 [ui.salvaPinguim,ui.perdaPinguim,ui.perdaDois].forEach(function(info){
  if(info)infos.push(info);});
 if(ui.pinguimAtivo)infos.push(ui.pinguimAtivo.info);
 ui.pinguimFila.forEach(function(item){infos.push(item.info);});
 infos.forEach(function(info){
  var dono=info.playerId||info.loserId;
  if(dono)info.eu=dono===ui.myId;});
 var qtdSalva=ui.salvaPinguim?
  Math.max(1,Math.min(2,ui.salvaPinguim.penguins||1)):1;
 ajustarFrasePinguim('salva-pinguim',ui.salvaPinguim,
  qtdSalva===2?'Você salvou os dois pinguins!':'Você salvou o seu pinguim!',
  qtdSalva===2?'salvou os dois pinguins!':'salvou o pinguim dele!',
  'salva-nome');
 if(ui.perdaPinguim)ajustarFrasePinguim('perda-pinguim',
  ui.perdaPinguim,
  'Você perdeu '+(ui.perdaPinguim.depois===0
   ?'o último pinguim':'um pinguim'),
  'perdeu '+(ui.perdaPinguim.depois===0
   ?'o último pinguim':'um pinguim'),'perda-nome');
 var elDois=document.getElementById('perde-dois');
 if(elDois&&ui.perdaDois&&elDois.classList.contains('rodando')){
  var txt=elDois.querySelector('.dois-txt1');
  if(txt)txt.innerHTML=ui.perdaDois.eu
   ?'Você perdeu<br>o último pinguim'
   :'<span style="color:'+
    playerColorInfo(ui.perdaDois.cor,true).texto+'">'+
    esc(ui.perdaDois.nome)+'</span> perdeu<br>o último pinguim';}}
/* v80: replay ao trocar de tela — antes, ir pra tela de outro
   jogador já caía no estado final (na vez dele), sem mostrar a
   animação do que os outros fizeram enquanto aquela tela não
   estava sendo vista. Agora cada tela lembra até qual seq viu
   (ui.teste.visto) e a troca reproduz, na perspectiva dela e
   na ordem, cada transição não vista: renderiza o "antes",
   roda os MESMOS detectores do jogo real (voo do bando que
   entra/superado que sai, recolher/descartar o anterior,
   bando voando pro descarte no todos-passaram, cenas de
   pinguim salvar/perder um/dois na fila única, intervalo do
   salvou v73) e espera a fila drenar antes do próximo passo.
   Ação sem voo no jogo real (passar/comprar, guardar ou
   descartar a comprada, trocar de cor, nova rodada) mostra o
   estado intermediário dela — "Aguardando NOME decidir…",
   contagem, descarte, cores, mãos novas — por uma pausa
   curta, sem inventar animação nova. A vez ("Sua vez"/borda/
   som/contorno) e a interação só chegam no fim do replay.
   Trocar de tela no meio cancela o replay (passo incompleto
   não marca como visto e repete ao voltar pra aquela tela) e
   começa o da tela nova; sair do teste também cancela. */
function cancelarAnimacoesTeste(){
 ui.animCartasGeracao++; /* timer de voo antigo não conclui */
 [ui.pinguimRetryTimer,ui.salvaPinguimTimer,ui.perdaPinguimTimer,
  ui.perdaDoisTimer,ui.contornoVezTimer].forEach(function(t){
   if(t)clearTimeout(t);});
 if(ui.pinguimAtivo&&ui.pinguimAtivo.timer)
  clearTimeout(ui.pinguimAtivo.timer);
 ui.pinguimRetryTimer=null;ui.salvaPinguimTimer=null;
 ui.perdaPinguimTimer=null;ui.perdaDoisTimer=null;
 ui.pinguimFila=[];ui.pinguimAtivo=null;ui.perdaPendente=null;
 ui.salvaPinguim=null;ui.perdaPinguim=null;ui.perdaDois=null;
 ui.animOponenteFila=[];ui.animOponenteOcultando=[];
 ui.animCartasAtiva=false;
 Array.prototype.forEach.call(
  document.querySelectorAll('.bando-voa'),function(el){el.remove();});
 ['salva-pinguim','perda-pinguim','perde-dois'].forEach(function(idEl){
  var el=document.getElementById(idEl);
  if(el){el.classList.remove('rodando');el.innerHTML='';}});
 var brilho=document.getElementById('brilho-vez');
 if(brilho)brilho.classList.remove('brilhando');
 ui.contornoVez=null;ui.contornoVezTimer=null;
 ui.contornoVezPendente=null;ui.avisoVezPendenteChave=null;}
function cancelarReplayTeste(){
 if(!ui.teste||!ui.teste.replay)return;
 if(ui.teste.replay.timer)clearTimeout(ui.teste.replay.timer);
 ui.teste.replay=null;
 cancelarAnimacoesTeste();}
function anunciarVezAoChegarTeste(id){
 /* borda/som da vez uma vez por estado nesta tela, esperando
    a fila de animações como no jogo real; esperando, o
    contorno da contagem de quem joga acende como no real */
 var vez=vezAtualTesteId(ui.view);
 if(!ui.view||ui.view.phase!=='playing'||!vez)return;
 if(vez===id){
  var chave=ui.state.seq+':'+id;
  if(!ui.teste.avisosVez[chave]){
   ui.teste.avisosVez[chave]=true;
   anunciarMinhaVez('teste:'+chave);}}
 else{
  ativarContornoVez(vez,'teste:'+ui.state.seq+':'+vez);
  render();}}
function finalizarReplayTeste(){
 if(!ui.teste||!ui.teste.replay)return;
 var id=ui.teste.replay.id;
 if(ui.teste.replay.timer)clearTimeout(ui.teste.replay.timer);
 ui.teste.replay=null;
 ui.view=viewFor(ui.state,id,presenceMap());
 atualizarEuPinguins();
 render();
 if(ui.view.phase==='roundEnd'&&!animacaoPinguimRodando())
  agendarNovaRodadaAutomatica(700);
 anunciarVezAoChegarTeste(id);}
function passoReplayTeste(){
 if(!ui.teste||!ui.teste.replay)return;
 var replay=ui.teste.replay;
 if(replay.id!==ui.myId){cancelarReplayTeste();return;}
 if(!replay.fila.length){finalizarReplayTeste();return;}
 var item=replay.fila.shift();
 var antes=viewFor(item.antes,replay.id,presenceMap());
 var depois=viewFor(item.depois,replay.id,presenceMap());
 ui.view=antes;render();
 /* chaves anti-repetição são por perspectiva aqui: a cena que
    já rodou ao vivo (ou no replay de outra tela) roda de novo
    nesta, que ainda não viu */
 limparChavesAnimacao();
 detectarMaoInicial(antes,depois);
 detectarBandoDescarte(antes,depois);
 detectarAnimacoesOponente(antes,depois);
 detectarSalvaPinguim(antes,depois);
 detectarPerdaPinguim(antes,depois);
 ui.view=depois;render();
 var teveAnimacao=maoInicialAtiva()||ui.animCartasAtiva||ui.animOponenteFila.length||
  animacaoPinguimRodando();
 var minimo=teveAnimacao?0:(movimentoReduzido()?400:650);
 var inicio=Date.now();
 var esperar=function(){
  if(!ui.teste||ui.teste.replay!==replay)return;
  var animando=maoInicialAtiva()||ui.animCartasAtiva||ui.animOponenteFila.length||
   animacaoPinguimRodando();
  var decorrido=Date.now()-inicio;
  if((animando&&decorrido<15000)||decorrido<minimo){
   replay.timer=setTimeout(esperar,100);return;}
  /* trava de segurança: fila presa não prende a tela no replay */
  if(animando)cancelarAnimacoesTeste();
  ui.teste.visto[replay.id]=item.depois.seq;
  ui.teste.historico=podarHistoricoTeste(
   ui.teste.historico,ui.teste.visto);
  replay.timer=setTimeout(passoReplayTeste,180);};
 replay.timer=setTimeout(esperar,100);}
function trocarTelaTeste(id){
 if(!ui.teste||!ui.state)return;
 var p=findPlayer(ui.state,id);if(!p)return;
 closeModal();
 if(id===ui.myId){render();return;}
 /* aviso da vez ainda esperando animação: se sair da tela de
    quem joga, ele pode avisar de novo ao voltar pra ela */
 if(ui.avisoVezPendenteChave&&
    ui.avisoVezPendenteChave.indexOf('teste:')===0)
  delete ui.teste.avisosVez[ui.avisoVezPendenteChave.slice(6)];
 var vistoId=typeof ui.teste.visto[id]==='number'
  ?ui.teste.visto[id]:ui.state.seq;
 var fila=transicoesReplayTeste(ui.teste.historico,vistoId);
 /* animação ao vivo/replay em andamento sai da frente: o
    replay da tela nova re-mostra o que ela não viu, incluindo
    a ação cuja cena estava rodando. Sem nada pra reproduzir,
    a cena de pinguim ao vivo segue e só muda a frase (v78). */
 cancelarMaoInicial();
 if(ui.teste.replay)cancelarReplayTeste();
 else if(fila.length)cancelarAnimacoesTeste();
 ui.myId=id;
 if(ui.peer)ui.peer.myId=id;
 ui.selecionadas=[];
 ui.quemContagemId=null;ui.quemContagemAte=0;
 if(ui.quemContagemTimer){clearTimeout(ui.quemContagemTimer);
  ui.quemContagemTimer=null;}
 if(fila.length){
  ui.teste.replay={id:id,fila:fila,timer:null};
  passoReplayTeste();
  return;}
 ui.view=viewFor(ui.state,id,presenceMap());
 atualizarEuPinguins();
 render();
 anunciarVezAoChegarTeste(id);}
function novaPartidaTeste(){
 if(!ui.teste)return;
 if(!doAction({type:'newMatch'}))return;
 limparChavesAnimacao(); /* rodada 1 de novo: cenas novas */
 ui.teste.avisosVez={};
 if(!doAction({type:'start'}))return;
 /* v80: partida nova, histórico novo — ninguém deve replay
    da partida anterior nem do lobby relâmpago do newMatch */
 ui.teste.replay=null;
 ui.teste.historico=[cloneJson(ui.state)];
 ui.teste.visto={};
 ui.state.players.forEach(function(p){
  ui.teste.visto[p.id]=ui.state.seq;});
 if(ui.view&&vezAtualTesteId(ui.view)===ui.myId){
  var chave=ui.state.seq+':'+ui.myId;
  ui.teste.avisosVez[chave]=true;}}
function sairDoTeste(){
 if(!ui.teste)return;
 var antes=ui.teste.antes||{};
 /* v80: sair no meio do replay cancela passo/cenas sem resíduo */
 if(ui.teste.replay&&ui.teste.replay.timer)
  clearTimeout(ui.teste.replay.timer);
 ui.teste.replay=null;cancelarMaoInicial();
 ui.animCartasGeracao++;
 [ui.novaRodadaTimer,ui.contornoVezTimer,ui.quemContagemTimer,
  ui.descarteSutilTimer,ui.pinguimRetryTimer,ui.salvaPinguimTimer,
  ui.perdaPinguimTimer,ui.perdaDoisTimer].forEach(function(t){
   if(t)clearTimeout(t);});
 (ui.anteriorLembreteTimers||[]).forEach(clearTimeout);
 if(ui.pinguimAtivo&&ui.pinguimAtivo.timer)
  clearTimeout(ui.pinguimAtivo.timer);
 ui.novaRodadaTimer=null;ui.novaRodadaChave=null;
 ui.contornoVez=null;ui.contornoVezTimer=null;
 ui.contornoVezPendente=null;ui.avisoVezPendenteChave=null;
 ui.quemContagemId=null;ui.quemContagemAte=0;ui.quemContagemTimer=null;
 ui.descarteSutilChave=null;ui.descarteSutilTimer=null;
 ui.descarteSutilMostrou=false;ui.anteriorLembreteChave=null;
 ui.anteriorLembreteTimers=[];
 ui.pinguimFila=[];ui.pinguimAtivo=null;ui.pinguimRetryTimer=null;
 ui.salvaPinguim=null;ui.perdaPinguim=null;ui.perdaDois=null;
 ui.salvaPinguimTimer=null;ui.perdaPinguimTimer=null;
 ui.perdaDoisTimer=null;ui.perdaPendente=null;
 ui.animOponenteFila=[];ui.animOponenteOcultando=[];
 ui.animCartasAtiva=false;
 Array.prototype.forEach.call(
  document.querySelectorAll('.bando-voa'),function(el){el.remove();});
 ['salva-pinguim','perda-pinguim','perde-dois'].forEach(function(id){
  var el=document.getElementById(id);
  if(el){el.classList.remove('rodando');el.innerHTML='';}});
 var brilho=document.getElementById('brilho-vez');
 if(brilho)brilho.classList.remove('brilhando');
 fecharDescarte(true);
 /* devolve as chaves das animações reais de antes do teste */
 ui.salvaPinguimChaves=antes.salvaPinguimChaves||{};
 ui.salvaPinguimChave=antes.salvaPinguimChave||null;
 ui.perdaPinguimChave=antes.perdaPinguimChave||null;
 ui.bandoDescarteChave=antes.bandoDescarteChave||null;
 ui.animOponenteChaves=antes.animOponenteChaves||{};
 ui.ultimoEventoSeq=typeof antes.ultimoEventoSeq==='number'
  ?antes.ultimoEventoSeq:-1;
 ui.teste=null;ui.testeConfig=null;
 ui.role=null;ui.view=null;ui.state=null;ui.peer=null;
 ui.relay=null;ui.relayStatus=null;ui.myId=null;
 ui.selecionadas=[];ui.codigoDigitado='';
 ui.qrAberto=false;ui.conviteAberto=false;ui.viewFimSegurada=null;
 ui.compradaAnimChave=null;
 if(ui.wakeLock&&ui.wakeLock.release){
  try{ui.wakeLock.release();}catch(e){/* ok */}
  ui.wakeLock=null;}
 closeModal();esconderToast();renderHome();}
/* menu superior estilo Pipoca (v20): faixa em degradê animado na
   paleta do verso oficial (lima/verde/teal/azul), arte do
   Alexandre no lugar do nome — flexível, encolhe antes dos
   botões pra nunca sobrepor (iPhone e iPad proporcional via
   --esc); texto da Rodada abaixo do menu, sem bloco e sem
   ocupar espaço no menu */
function arteHtml(classe){return '<img class="'+classe+'" src="'+
 cartasImg().arte+'" alt="Nanatoridori" draggable="false">';}
function headerHtml(extra,rodada){var v=ui.view;
 return '<header class="topo menu-superior">'+
 '<button class="titulo-arte" data-action="menu-logo" '+
 'aria-label="Menu do jogo" aria-haspopup="dialog">'+
 arteHtml('arte-menu')+'</button>'+
 '<span class="topo-botoes">'+botaoCoresTesteHtml()+(extra||'')+
 (v&&!ui.teste&&!(animacaoPinguimRodando()&&
   (ui.viewFimSegurada||v.phase==='matchEnd'))
  ?'<button class="btn-pequeno" data-action="convite">Convite</button>':'')+
 '</span><span id="status-bolinha" class="status-bolinha oculta"></span>'+
 (rodada?'<div class="dentinho">Rodada '+rodada+'</div>':'')+'</header>';}
/* Menu do logo (v30, igual ao Pipoca, prévia aprovada): tocar
   na arte abre a janela do jogo — título, os pinguins DO JOGO
   na cor do usuário (quantos ele tiver), bolinhas pra trocar
   de cor (os pinguins mudam junto), Como jogar, Ver o vídeo,
   Sair da sala e Fechar. Fecha tocando fora ou em Fechar. */
function openMenuLogo(){var v=ui.view;if(!v)return;
 var eu=v.players.filter(function(p){return p.id===ui.myId;})[0];
 var cor=eu?eu.color:corParaEntrar();
 var cores=PLAYER_COLORS.map(function(c){
  return '<button data-action="cor-menu" data-cor="'+c.id+'" '+
   'style="--cor-personagem:'+c.hex+'" aria-label="'+esc(c.name)+', '+esc(c.cor)+'"'+
   (c.id===cor?' class="on"':'')+'>'+aveHtml(c.id,'menu-mini-ave')+'</button>';}).join('');
 openModal('<div class="menu-logo"><h2>Nanatoridori</h2>'+
  '<div class="menu-logo-selo">'+
  pinguinsHtml(cor,eu?eu.penguins:2,'menu-logo-pinguim')+'</div>'+
  '<div class="menu-logo-cores">'+cores+'</div>'+
  '<button class="menu-logo-botao" data-action="como-jogar">Como jogar</button>'+
  '<button class="menu-logo-botao ver-video" data-action="ver-video">Ver o vídeo</button>'+
  '<button class="menu-logo-fantasma" data-action="sair">Sair da sala</button>'+
  '<button class="menu-logo-fantasma" data-action="fechar-modal">Fechar</button>'+
  '</div>','menu-logo');}
/* tela inicial no conceito da árvore do verso (v20): copa em
   bolhas verdes/teal/azuis, castelinhos, tronco azul-claro atrás
   dos botões e cordão de luzinhas; arte substitui a letra e o
   pinguim único do topo sai (ficam os dois ao lado do nome) */
function arvoreSvgHtml(){return '<svg class="arvore-fundo" viewBox="0 0 430 748"'+
 ' preserveAspectRatio="xMidYMin slice" aria-hidden="true">'+
 '<g opacity=".55"><circle cx="86" cy="150" r="78" fill="#90cc98"/>'+
 '<circle cx="196" cy="104" r="92" fill="#b5d4a3"/>'+
 '<circle cx="322" cy="140" r="86" fill="#76b49e"/>'+
 '<circle cx="392" cy="232" r="64" fill="#647eab" opacity=".65"/>'+
 '<circle cx="40" cy="252" r="62" fill="#5aa469"/>'+
 '<circle cx="150" cy="218" r="70" fill="#7fc98f"/>'+
 '<circle cx="282" cy="222" r="66" fill="#4f7fa8" opacity=".55"/></g>'+
 '<g opacity=".8"><path d="M44 196 l16-26 16 26 v34 h-32z" fill="#a8d8d0"/>'+
 '<rect x="55" y="206" width="10" height="14" rx="4" fill="#ffe9a3"/>'+
 '<path d="M352 262 l15-24 15 24 v32 h-30z" fill="#a8d8d0"/>'+
 '<path d="M348 264 l19-30 19 30z" fill="#2c3e70"/>'+
 '<rect x="362" y="272" width="9" height="13" rx="4" fill="#ffe9a3"/></g>'+
 '<path d="M196 300 C200 420 202 560 200 748 L232 748 C230 560 232 420 236 300'+
 ' C226 318 206 318 196 300Z" fill="#a8d8e8" opacity=".38"/>'+
 '<path d="M210 330 C160 300 110 292 62 306" stroke="#a8d8e8" stroke-width="13"'+
 ' fill="none" stroke-linecap="round" opacity=".38"/>'+
 '<path d="M222 330 C272 300 322 292 370 306" stroke="#a8d8e8" stroke-width="13"'+
 ' fill="none" stroke-linecap="round" opacity=".38"/>'+
 '<path d="M70 286 Q215 336 360 286" stroke="#2c5a63" stroke-width="2"'+
 ' fill="none" stroke-dasharray="1 9" stroke-linecap="round" opacity=".6"/></svg>';}
/* v86: personagem (ave+cor), placas e animações da home */
function persImg(){return global.NANATORIDORI_PERSONAGENS||{interface:{},aves:{},sprites:{}};}
function aveHtml(id,classe){
 var palpebras=id==='coruja'
  ?'<span class="palpebra grande esq"></span><span class="palpebra grande dir"></span>'+
   '<span class="palpebra pequena esq"></span><span class="palpebra pequena dir"></span>':'';
 return '<span class="ave-wrap '+(classe||'')+'" data-ave="'+id+'">'+
  '<img class="ave-img" src="'+(persImg().aves[id]||'')+'" alt="" draggable="false">'+
  palpebras+
  '<span class="ave-sprite" aria-hidden="true"></span></span>';}
/* v89: coruja não gira — pisca. Só as pálpebras (camadas sobre
   os olhos, mesma geometria), 0,26s, sem deformar nada. */
function piscarCoruja(wrap,qual){
 if(!wrap||movimentoReduzido())return;
 var sels=qual==='pequena'?'.palpebra.pequena':'.palpebra.grande';
 /* v96: as pálpebras são posicionadas pela caixa da IMAGEM, não
    pela do círculo. Desde a v95 a imagem ocupa 76% do círculo e
    as porcentagens antigas (pensadas pra imagem cheia) jogavam a
    pálpebra direita da corujinha pra fora, como um item branco
    ao lado dela. Coordenadas medidas na arte (x,y,largura,altura
    em % da imagem): olhos grandes em 33,5/61,5, corujinha em
    74/84,5. */
 var img=wrap.querySelector('.ave-img');
 var caixas=qual==='pequena'?
  {esq:[74,53.5,8.5,7],dir:[84.5,53.5,8.5,7]}:
  {esq:[33.5,23.5,17,11],dir:[61.5,23.5,17,11]};
 wrap.querySelectorAll(sels).forEach(function(p){
  if(img&&img.offsetWidth){
   var c=caixas[p.classList.contains('dir')?'dir':'esq'];
   p.style.left=(img.offsetLeft+img.offsetWidth*c[0]/100)+'px';
   p.style.top=(img.offsetTop+img.offsetHeight*c[1]/100)+'px';
   p.style.width=(img.offsetWidth*c[2]/100)+'px';
   p.style.height=(img.offsetHeight*c[3]/100)+'px';}
  p.classList.remove('piscando');void p.offsetWidth;
  p.classList.add('piscando');});}
function movimentoReduzido(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}}
function tocarSprite(wrap){
 if(!wrap||movimentoReduzido())return;
 var id=wrap.getAttribute('data-ave'),sp=persImg().sprites[id];
 if(id==='coruja'){piscarCoruja(wrap,'grande');
  setTimeout(function(){piscarCoruja(wrap,'pequena');},180);return;}
 if(id==='periquito'){abanarLeque(wrap);return;}
 var el=wrap.querySelector('.ave-sprite'),img=wrap.querySelector('.ave-img');
 if(!sp||!el||!img||wrap._animando)return;
 /* v88: a mesma ave nunca anima em dois lugares ao mesmo tempo
    (avatar x botão, pop-up x home): se outra instância dela já
    está animando, esta espera o próximo ciclo. */
 var gemea=document.querySelectorAll('.ave-wrap[data-ave="'+id+'"]');
 for(var gi=0;gi<gemea.length;gi++)
  if(gemea[gi]!==wrap&&gemea[gi]._animando)return;
 wrap._animando=true;
 /* v87: sprite ocupa exatamente a caixa da ave estática. O quadro
    tem 11px de margem transparente de cada lado (22 no original,
    sprites embutidos na metade); o conteúdo do quadro é a ave.
    Só troca depois de decodificar — ave visível o tempo todo. */
 var pre=new Image();
 pre.onload=function(){
  if(!document.contains(wrap)){wrap._animando=false;return;}
  var wr=wrap.getBoundingClientRect(),ir=img.getBoundingClientRect();
  if(!ir.width||!ir.height){wrap._animando=false;return;}
  var margem=11,cw=sp.fw-2*margem,ch=sp.fh-2*margem;
  el.style.width=(ir.width*sp.fw/cw)+'px';
  el.style.height=(ir.height*sp.fh/ch)+'px';
  el.style.left=(ir.left-wr.left-margem*ir.width/cw)+'px';
  el.style.top=(ir.top-wr.top-margem*ir.height/ch)+'px';
  el.style.backgroundImage='url('+sp.img+')';
  el.style.backgroundSize=(sp.cols*100)+'% '+(sp.frames/sp.cols*100)+'%';
  el.style.backgroundPosition='0% 0%';
  el.style.display='block';img.style.visibility='hidden';
  var f=0;
  wrap._spriteTimer=setInterval(function(){
   if(!document.contains(wrap)){clearInterval(wrap._spriteTimer);return;}
   var col=f%sp.cols,row=Math.floor(f/sp.cols),rows=sp.frames/sp.cols;
   el.style.backgroundPosition=(col/(sp.cols-1)*100)+'% '+(rows>1?row/(rows-1)*100:0)+'%';
   f++;
   if(f>=sp.frames){clearInterval(wrap._spriteTimer);wrap._animando=false;
    el.style.display='none';img.style.visibility='';}
  },50);};
 pre.onerror=function(){wrap._animando=false;};
 pre.src=sp.img;}
function pararTimersInicio(){
 ['homeAnimTimer','avatarAnimTimer','avatarAnimDelay','popupAnimTimer',
  'corujaGrandeTimer','corujaPequenaTimer'].forEach(function(k){
  if(ui[k]){clearInterval(ui[k]);ui[k]=null;}});}
function ligarAnimacoesInicio(){
 pararTimersInicio();
 if(movimentoReduzido())return;
 var ultima=null;
 ui.homeAnimTimer=setInterval(function(){
  var aves=[].slice.call(document.querySelectorAll(
   '.placa-botao .ave-wrap,.mini-placa .ave-wrap')).filter(
   function(a){return a.getAttribute('data-ave')!=='coruja';});
  if(!aves.length||document.hidden)return;
  var avWrap=document.querySelector('.avatar-personagem .ave-wrap');
  var candidatas=aves.filter(function(a){return a!==ultima&&!a._animando&&
   !(avWrap&&avWrap._animando&&
     a.getAttribute('data-ave')===avWrap.getAttribute('data-ave'));});
  var alvo=candidatas[Math.floor(Math.random()*candidatas.length)];
  if(!candidatas.length)return;
  ultima=alvo;tocarSprite(alvo);},10000);
 /* avatar defasado 5s do sorteio dos botões pra não coincidirem */
 /* v89: as duas corujas do Como jogar piscam sozinhas, em
    momentos aleatórios independentes (2,5–6s), fora do sorteio */
 ['corujaGrandeTimer','corujaPequenaTimer'].forEach(function(k,qi){
  var piscar=function(){if(!document.hidden)
   piscarCoruja(document.querySelector(
    '.mini-placa .ave-wrap[data-ave="coruja"]'),
    qi?'pequena':'grande');};
  ui[k]=setTimeout(function(){piscar();
   ui[k]=setInterval(piscar,60000);},600+qi*900);});
 ui.avatarAnimDelay=setTimeout(function(){
  ui.avatarAnimTimer=setInterval(function(){
   if(document.hidden)return;
   tocarSprite(document.querySelector('.avatar-personagem .ave-wrap'));
  },10000);
  if(!document.hidden)
   tocarSprite(document.querySelector('.avatar-personagem .ave-wrap'));
 },5000);}
function ligarAnimacaoPopup(){
 if(ui.popupAnimTimer)clearInterval(ui.popupAnimTimer);
 if(movimentoReduzido())return;
 var ultima=null;
 ui.popupAnimTimer=setInterval(function(){
  var opcoes=[].slice.call(document.querySelectorAll('.personagem-opcao:not(.atual) .ave-wrap'));
  if(!opcoes.length){clearInterval(ui.popupAnimTimer);ui.popupAnimTimer=null;return;}
  if(document.hidden)return;
  var candidatas=opcoes.filter(function(a){return a!==ultima;});
  var alvo=candidatas[Math.floor(Math.random()*candidatas.length)];
  ultima=alvo;tocarSprite(alvo);},10000);}
function pulsoPersonagem(el){
 if(!el||movimentoReduzido())return;
 el.classList.remove('pulso-personagem');void el.offsetWidth;
 el.classList.add('pulso-personagem');
 el.addEventListener('animationend',function limpar(ev){
  if(ev.animationName.indexOf('pulso')!==0)return;
  el.classList.remove('pulso-personagem');
  el.removeEventListener('animationend',limpar);});}
function avatarHtml(cor){
 var info=playerColorInfo(cor);
 return '<button type="button" class="avatar-personagem" data-action="cor-inicio" '+
  'style="--cor-personagem:'+info.hex+'" aria-label="Seu personagem: '+
  esc(info.name)+', '+esc(info.cor)+'. Toque para trocar">'+
  '<span class="avatar-circulo">'+aveHtml(info.id,'avatar-ave')+
  '</span></button>';}
function placaBotaoHtml(acao,placa,ave,rotulo,extra,classeAve){
 return '<button type="button" class="placa-botao '+acao+' '+(extra||'')+
  '" data-action="'+acao+'" '+attrsExigeNome()+' aria-label="'+rotulo+'">'+
  '<img class="placa-img" src="'+placa+'" alt="" draggable="false">'+
  aveHtml(ave,'placa-ave '+(classeAve||''))+
  '<span class="placa-texto">'+rotulo+'</span></button>';}
function nomeCampoHtml(){var nome=ui.nomeDigitado!=null?ui.nomeDigitado:myName();
 var cor=corParaEntrar();
 return '<div class="nome-linha">'+
 avatarHtml(cor)+
 '<span class="campo-nome"><img class="campo-nome-img" src="'+persImg().interface.campoNome+'" alt="" draggable="false">'+
 '<input id="nome" maxlength="30" autocomplete="name" value="'+esc(nome)+'" placeholder="Seu nome"></span>'+
 '<span class="nome-pinguins">'+pinguinsHtml(cor,2)+'</span></div>';}
/* v90: placa azul-clara orgânica do Continuar (SVG próprio,
   contorno verde, ramo no canto superior esquerdo) */
function placaContinuarSvg(){
 return '<svg class="placa-continuar-svg" viewBox="0 0 430 104" aria-hidden="true">'+
 '<path d="M28 30 C70 14 140 22 215 18 C290 14 360 16 402 30 C424 38 424 66 402 76 C356 92 288 86 215 90 C142 94 72 92 30 78 C8 70 8 38 28 30Z" fill="#cfe3f5" stroke="#14532d" stroke-width="3.5"/>'+
 '<path d="M40 46 C120 38 300 40 392 46 M48 66 C140 60 290 62 384 66" stroke="#a9c8e4" stroke-width="2.5" fill="none" stroke-linecap="round"/>'+
 '<g transform="translate(38 8)"><path d="M0 18 C6 8 14 3 24 2" stroke="#7a4a21" stroke-width="3" fill="none" stroke-linecap="round"/>'+
 '<path d="M8 10 C2 0 4 -8 12 -12 C16 -4 14 5 8 10Z" fill="#57b34a" stroke="#14532d" stroke-width="1.6"/>'+
 '<path d="M18 5 C16 -6 21 -13 30 -14 C31 -5 26 3 18 5Z" fill="#7cc95e" stroke="#14532d" stroke-width="1.6"/></g></svg>';}
function renderHome(){ligarAnimacaoIndicador(null);
 if(ui.pendingInvite)return renderInviteLanding();
 var saved=savedGame(),nomeOk=nomePreenchido(ui.nomeDigitado!=null?ui.nomeDigitado:myName());
 var html='<main class="tela inicial arvore'+(saved?' com-salva':'')+'">'+arvoreSvgHtml()+
  '<div class="inicial-conteudo"><div class="logo-area">'+arteHtml('arte-inicio')+
  '<p class="sub">Reúna seu bando!</p></div>'+nomeCampoHtml();
 if(saved){var ps=saved.state.players.map(function(p){return p.name;}).join(', ');
  html+='<button class="placa-continuar" data-action="continuar">'+placaContinuarSvg()+
   '<span class="placa-continuar-texto"><strong>Continuar partida salva</strong>'+
   '<small>'+esc(ps)+(saved.state.round?' · Rodada '+saved.state.round:' · Sala aberta')+'</small></span></button>'+
   '<button class="btn-texto apagar-salva" data-action="apagar-salva">Apagar partida salva</button>';}
 html+='<div class="botoes-placas">'+
  placaBotaoHtml('criar',persImg().interface.placaCriar,'periquito',
   ui.criandoSala?'Criando a sala…':'Criar uma sala',
   (nomeOk&&!ui.criandoSala)?'':'cinza','ave-criar')+
  placaBotaoHtml('abrir-entrar',persImg().interface.placaEntrar,'tucano',
   'Entrar numa sala',nomeOk?'':'cinza','ave-entrar')+'</div>';
 html+='<p id="aviso-nome" class="aviso-nome">Preencha seu nome para entrar</p>'+
  '<div class="icones-inicio">'+
  '<button data-action="como-jogar" class="mini-placa">'+aveHtml('coruja','mini-ave')+
  '<span class="mini-placa-img"><img src="'+persImg().interface.placaAjuda+'" alt="" draggable="false"><span class="mini-simbolo ajuda">?</span></span>Como jogar</button>'+
  '<button data-action="ver-video" class="mini-placa">'+aveHtml('cartola','mini-ave')+
  '<span class="mini-placa-img"><img src="'+persImg().interface.placaVideo+'" alt="" draggable="false"><span class="mini-simbolo video">▶</span></span>Ver o vídeo</button></div>'+
  '<footer>Nanatoridori celulares · versão '+VERSAO_ATUAL+'</footer></div></main>';
 $app.innerHTML=html;ajustarHomeNavegador();ligarCamposInicio();atualizarBotoesNome();atualizarBotaoEntrarCodigo();ligarAnimacoesInicio();}
function renderInviteLanding(){
 var nome=ui.nomeDigitado!=null?ui.nomeDigitado:myName();
 $app.innerHTML='<main class="tela inicial arvore">'+arvoreSvgHtml()+
 '<div class="inicial-conteudo"><div class="logo-area">'+arteHtml('arte-inicio')+
 '<p class="sub">Você foi convidado para uma sala</p></div>'+nomeCampoHtml()+
 '<button class="btn-grande entrar convite-entrar" data-action="aceitar-convite">Entrar na sala</button>'+
 '<p id="aviso-nome" class="aviso-nome">Preencha seu nome para entrar</p>'+
 '<footer>Nanatoridori celulares · versão '+VERSAO_ATUAL+'</footer></div></main>';
 ajustarHomeNavegador();ligarCamposInicio();atualizarBotoesNome();}
function ligarCamposInicio(){
 var nome=document.getElementById('nome');
 if(nome){nome.addEventListener('input',function(){ui.nomeDigitado=nome.value;
   saveName();atualizarBotoesNome();
   if(!ui.corInicialManual){var av=document.querySelector('.avatar-personagem');
    if(av){var tmp=document.createElement('div');
     tmp.innerHTML=avatarHtml(corParaEntrar());av.replaceWith(tmp.firstChild);}
    var pin=document.querySelector('.nome-pinguins');
    if(pin)pin.innerHTML=pinguinsHtml(corParaEntrar(),2);}});
  nome.addEventListener('keydown',function(ev){if(ev.key==='Enter'){
   if(ui.pendingInvite)aceitarConviteTela();}});}
 ligarCampoCodigo();
}
function ligarCampoCodigo(){
 var codigo=document.getElementById('codigo');
 if(codigo){codigo.addEventListener('input',function(){
   codigo.value=codigo.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,3);
   ui.codigoDigitado=codigo.value;atualizarBotaoEntrarCodigo();});
  codigo.addEventListener('keydown',function(ev){
   if(ev.key==='Enter'){if(codigoCompleto(codigo.value))enterByCode(codigo.value);
    else pulsarCodigo();}});}
}
function aceitarConviteTela(){if(!nomePreenchido(ui.nomeDigitado!=null?ui.nomeDigitado:myName())){
  avisarFaltaNome();return;}saveName();acceptInvite(ui.pendingInvite);}
function renderLobby(){var v=ui.view;if(!v)return renderHome();pararTimersInicio();ligarAnimacaoIndicador(null);
 var pode=v.players.length>=2&&v.players.every(function(p){return p.connected;});
 $app.innerHTML='<main class="tela inicial arvore lobby-tela">'+arvoreSvgHtml()+headerHtml()+
 '<section class="lobby">'+(ui.teste?''
  :'<p class="codigo-rotulo">Código da sala</p>'+
   '<div class="codigo-grande">'+esc(ui.relay&&ui.relay.roomCode||'···')+
   '<button class="btn-pequeno" data-action="novo-codigo" aria-label="Gerar outro código">↻</button></div>')+
 '<h2>Quem já entrou: '+v.players.length+' de 6</h2><ul class="jogadores">'+
 v.players.map(function(p){var info=playerColorInfo(p.color);
  var meu=p.id===ui.myId;
  return '<li class="lobby-jogador">'+(meu
   ?'<button type="button" class="lobby-avatar tocavel" data-action="escolher-cor" '+
    'style="--cor-personagem:'+info.hex+'" aria-label="Seu personagem: '+
    esc(info.name)+'. Toque para trocar">'+aveHtml(info.id,'lobby-ave')+'</button>'
   :'<span class="lobby-avatar" style="--cor-personagem:'+info.hex+'">'+
    aveHtml(info.id,'lobby-ave')+'</span>')+'<span class="lobby-nome">'+nomeDeHtml(p,true)+
  (p.id===ui.myId?' (você)':'')+(p.connected?'':' · desconectado')+'</span></li>';}).join('')+'</ul>'+
 (ui.teste?''
  :'<button class="btn-grande qr" data-action="mostrar-qr">Mostrar QR Code do convite</button>')+
 '<button class="btn-grande criar'+(pode?'':' cinza')+'" data-action="comecar"'+
 (pode?'':' disabled')+'>Começar'+
 '<small>'+(v.players.length<2?'Precisa de 2 a 6 jogadores'
  :'8 cartas para cada um')+'</small></button>'+
 '<button class="btn-texto" data-action="sair">Sair</button></section>'+
 '<footer>Nanatoridori celulares · versão '+VERSAO_ATUAL+'</footer></main>';
 atualizarBolinhaStatus();}
/* topo da mesa discreto: quantas cartas cada oponente tem
   (a própria quantidade não aparece, v38), nas cartinhas em
   leque do Sea Salt — sem bolinha: borda e número na cor da
   pessoa, miolo em degradê bem sutil dessa cor (quase branco
   em cima, tinta suave embaixo), menor e menos chamativo.
   Tocar mostra só o nome da pessoa, sem bloco. */
function cartinhasQuantidadeHtml(p,i){
 var info=playerColorInfo(p.color),gid='g-quantidade-'+i;
 return '<svg class="cartas-simbolo" viewBox="0 0 38 28" aria-hidden="true" focusable="false">'+
  '<defs><linearGradient id="'+gid+'" x1="0" y1="0" x2="0" y2="1">'+
  '<stop offset="0" stop-color="'+clarear(info.hex,.94)+'"/>'+
  '<stop offset=".55" stop-color="'+clarear(info.hex,.84)+'"/>'+
  '<stop offset="1" stop-color="'+clarear(info.hex,.64)+'"/>'+
  '</linearGradient></defs><g fill="url(#'+gid+')" stroke="currentColor" stroke-width="1.8">'+
  '<rect x="4" y="5" width="13" height="19" rx="2.5" transform="rotate(-14 10 24)"></rect>'+
  '<rect x="21" y="5" width="13" height="19" rx="2.5" transform="rotate(14 28 24)"></rect>'+
  '<rect x="12.5" y="3" width="13" height="19" rx="2.5"></rect></g></svg>';}
function contagensHtml(v){
 var oponentes=v.players.filter(function(p){return p.id!==ui.myId;});
 if(!oponentes.length)return '';
 var quem=ui.quemContagemAte>Date.now()?oponentes.filter(function(p){
  return p.id===ui.quemContagemId;})[0]:null;
 return '<div class="contagens-faixa">'+oponentes.map(function(p,i){
  var vez=v.currentId===p.id&&v.phase==='playing';
  var brilha=vez&&contornoVezAtivo(p.id);
  return '<button type="button" class="contagem'+(vez?' vez':'')+
   (brilha?' vez-brilha':'')+(p.out?' fora':'')+'"'+
   ' data-action="quem-contagem" data-id="'+esc(p.id)+'"'+
   ' style="color:'+playerColorInfo(p.color,true).texto+
   (brilha?';animation-delay:-'+atrasoContornoVez()+'ms':'')+'"'+
   ' aria-label="'+esc(p.name)+': '+p.handCount+
   (p.handCount===1?' carta':' cartas')+'">'+
   cartinhasQuantidadeHtml(p,i)+'<strong>'+p.handCount+'</strong></button>';}).join('')+
  '<span id="quem-contagem" class="quem-contagem'+(quem?' on':'')+'"'+
  (quem?' style="color:'+playerColorInfo(quem.color,true).texto+'"':'')+'>'+
  (quem?esc(quem.name):'')+'</span></div>';}
function mostrarQuemContagem(id){
 var v=ui.view;if(!v)return;
 var p=v.players.filter(function(x){return x.id===id;})[0];
 if(!p||p.id===ui.myId)return;
 ui.quemContagemId=p.id;ui.quemContagemAte=Date.now()+2600;
 var el=document.getElementById('quem-contagem');
 if(el){el.textContent=p.name;el.style.color=playerColorInfo(p.color,true).texto;
  el.classList.add('on');}
 if(ui.quemContagemTimer)clearTimeout(ui.quemContagemTimer);
 ui.quemContagemTimer=setTimeout(function(){
  ui.quemContagemTimer=null;ui.quemContagemId=null;ui.quemContagemAte=0;
  var atual=document.getElementById('quem-contagem');
  if(atual)atual.classList.remove('on');},2600);}
function selecaoValida(v){var hand=v.you.hand,idx=ui.selecionadas;
 if(!idx.length)return false;var val=hand[idx[0]].value;
 return idx.every(function(i,k){return hand[i]&&hand[i].value===val&&(!k||i===idx[k-1]+1);});}
function podeJogar(v){if(!selecaoValida(v))return false;
 var cards=ui.selecionadas.length;
 var val=v.you.hand[ui.selecionadas[0]].value;
 return stronger({value:val,cards:new Array(cards)},v.active);}
/* v62: rótulo do bando só com o nome do dono — quantidade e
   número já estão evidentes nas cartas (sem NdeN) */
function rotuloBandoHtml(dono,deslocamento){
 return '<p class="bando-rotulo"'+(deslocamento?
  ' style="transform:translateX('+deslocamento.toFixed(1)+'px)"':'')+'>'+
  (dono?'<span class="bando-quem">'+nomeDeHtml(dono,true)+'</span>':'')+'</p>';}
/* bando na mesa em leque adequado à tela (v17): atual e anterior
   lado a lado sem sobrepor, quantidade sempre visível */
/* v94: o palco do jogo mora DENTRO da área visível
   (visualViewport: offsetLeft/offsetTop + width/height em px
   CSS de layout), e toda a geometria é calculada por essa área.
   A v93 multiplicava width/height pela escala para recuperar o
   tamanho de layout — mas com zoom preso (pinça, zoom que ficou
   de versão anterior, Safari que não desfaz ao fechar o
   teclado/modal) a área visível é menor que o layout, e logo,
   Placar, pinguins e mão continuavam fora do enquadramento.
   Agora, com zoom, o jogo se dimensiona como num aparelho do
   tamanho da área visível e fica inteiro dentro dela; sem zoom
   (escala 1) visualViewport = layout e nada muda. Com teclado,
   a altura visível encolhe e a página compacta, como desde a
   v33. Campos continuam >=16px (sem gatilho de zoom do iOS) e
   não usamos maximum-scale/user-scalable=no. */
function janelaVisivel(){var vv=typeof visualViewport!=='undefined'?
 visualViewport:null;
 if(vv&&vv.width&&vv.height)return{x:vv.offsetLeft||0,
  y:vv.offsetTop||0,largura:vv.width,altura:vv.height,
  escala:vv.scale||1};
 return{x:0,y:0,largura:typeof innerWidth!=='undefined'?innerWidth:393,
  altura:typeof innerHeight!=='undefined'?innerHeight:852,escala:1};}
function larguraJanela(){return janelaVisivel().largura;}
function alturaJanela(){return janelaVisivel().altura;}
function tipoAparelhoAtual(){
 var menor=Math.min(screen.width||innerWidth,screen.height||innerHeight);
 return tipoAparelhoTela(menor,'ontouchstart' in window,
  navigator.userAgent,navigator.maxTouchPoints||0);}
function larguraTelaMesa(){var tipo=tipoAparelhoAtual();
 return larguraConteudoTela(larguraJanela(),alturaJanela(),
  tipo==='ipad'||tipo==='tablet');}
function escalaAtual(){return escalaTela(larguraTelaMesa(),alturaJanela());}
/* v96: app web instalado x navegador. No iOS, navigator.standalone
   identifica o ícone da tela inicial; display-mode cobre os demais
   modos instalados. Fora disso é navegador (Safari/Chrome), onde as
   barras comem altura útil e a home precisa encolher proporcional. */
function appInstalado(){
 if(typeof navigator!=='undefined'&&navigator.standalone)return true;
 try{return typeof matchMedia==='function'&&
  matchMedia('(display-mode: standalone),'+
   '(display-mode: fullscreen),(display-mode: minimal-ui)').matches;}
 catch(e){return false;}}
function aplicarEscala(){
 /* v33: altura/largura visíveis reais (visualViewport) gravadas
    sem redesenhar — com o teclado aberto isto encolhe a página
    e compacta a inicial sem substituir o campo focado (v28). */
 var jv=janelaVisivel(),raiz=document.documentElement.style;
 raiz.setProperty('--altura-visivel',jv.altura+'px');
 raiz.setProperty('--largura-visivel',jv.largura+'px');
 raiz.setProperty('--vv-esquerda',jv.x+'px');
 raiz.setProperty('--vv-topo',jv.y+'px');
 var instalado=appInstalado();
 if(document.body){
  document.body.classList.toggle('zoom-preso',jv.escala>1.01);
  document.body.classList.toggle('instalado',instalado);
  document.body.classList.toggle('navegador',!instalado);}
 /* sem zoom, página nunca rola; com zoom, não brigar com o
    deslocamento da área visível (o palco segue o offset) */
 if(jv.escala<=1.01){
  if(typeof scrollX!=='undefined'&&(scrollX||scrollY))scrollTo(0,0);
  if(document.documentElement.scrollTop)
   document.documentElement.scrollTop=0;
  if(document.body&&document.body.scrollTop)
   document.body.scrollTop=0;}
 var esc=escalaAtual();
 var escHome=Math.min(esc,Math.max(.82,alturaJanela()/760));
 /* v96: SÓ no navegador a home usa escala própria, medida na
    tela real por ajustarHomeNavegador (sem as barras do Safari
    ela cabia; com as barras, a versão com partida salva passava
    ~88px e rolava). Aqui ela parte da escala atual; o ajuste
    encolhe só o necessário pra caber inteira, sem rolagem.
    No app web instalado escInicial = escHome: tamanho intocado.
    Com o teclado aberto mantém a compactação/rolagem de antes,
    sem encolher a home até sumir. */
 raiz.setProperty('--esc',esc.toFixed(3));
 raiz.setProperty('--esc-home',escHome.toFixed(3));
 raiz.setProperty('--esc-inicial',escHome.toFixed(3));
 raiz.setProperty('--esc-inicial-salva',escHome.toFixed(3));
 ajustarHomeNavegador();
 if(cartasImg().fundo)document.documentElement.style.setProperty(
  '--fundo-arvore','url('+cartasImg().fundo+')');
 return esc;}
/* v96: mede a home já montada e encolhe a escala dela (só dela,
   só no navegador) até caber na altura visível, sem rolagem.
   Algumas peças não encolhem linearmente (placas limitadas pela
   largura), por isso medir e repetir em vez de fórmula fixa.
   App instalado, teclado aberto e telas muito baixas ficam como
   estavam. Chamado após montar a home e a cada resize. */
function ajustarHomeNavegador(){
 if(!document.body)return;
 if(document.body.classList.contains('teclado-aberto'))return;
 if(janelaVisivel().altura<520)return;
 var conteudo=document.querySelector('.tela.inicial>.inicial-conteudo');
 if(!conteudo)return;
 var tela=conteudo.parentElement;
 var variavel=tela.classList.contains('com-salva')?
  '--esc-inicial-salva':'--esc-inicial';
 var raiz=document.documentElement.style;
 var escala=parseFloat(raiz.getPropertyValue(variavel))||1;
 for(var i=0;i<5&&tela.scrollHeight>tela.clientHeight+1;i++){
  escala=Math.max(.5,escala*tela.clientHeight/tela.scrollHeight*.995);
  raiz.setProperty(variavel,escala.toFixed(3));}
 if(tela.scrollTop)tela.scrollTop=0;}
function bandoLequeHtml(cards,classe,attrs,geo,estilo){
 var meio=(cards.length-1)/2,n=cards.length;
 var passoAng=n>1?Math.min(8,24/(n-1)):0;
 var margem=geo?-(geo.largura-geo.passo):-11;
 return '<div class="bando '+(classe||'')+'" '+(attrs||'')+
  (estilo?' style="'+estilo+'"':'')+'>'+
  cards.map(function(c,i){return cartaHtml(c,{
   style:(geo?'width:'+geo.largura.toFixed(1)+'px;':'')+
    (i?'margin-left:'+margem.toFixed(1)+'px;':'margin-left:0;')+
    '--rot:'+((i-meio)*passoAng).toFixed(1)+'deg;--dy:'+
    Math.round(Math.abs(i-meio)*6)+'px;z-index:'+(i+1)});}).join('')+'</div>';}
function agendarDescarteSutil(chave){
 if(ui.descarteSutilChave===chave)return;
 ui.descarteSutilChave=chave;ui.descarteSutilMostrou=false;
 if(ui.descarteSutilTimer)clearTimeout(ui.descarteSutilTimer);
 ui.descarteSutilTimer=setTimeout(function(){
  var el=document.querySelector('.descarte-alvo');
  if(!el)return;ui.descarteSutilMostrou=true;
  el.classList.add('mostra','pisca-uma');
  setTimeout(function(){el.classList.remove('pisca-uma');},2100);},2000);}
/* v51: lembrete da decisão do bando anterior — se nada for
   feito, a borda das cartas pisca aos 2s e de novo aos 10s
   (do início da decisão); depois disso, não pisca mais.
   Redesenho não reinicia a contagem (mesma chave). */
function agendarLembreteAnterior(chave){
 if(ui.anteriorLembreteChave===chave)return;
 ui.anteriorLembreteChave=chave;
 (ui.anteriorLembreteTimers||[]).forEach(clearTimeout);
 ui.anteriorLembreteTimers=[2000,10000].map(function(ms){
  return setTimeout(function(){
   if(ui.anteriorLembreteChave!==chave)return;
   var el=document.querySelector('.bando-anterior');
   if(!el||el.classList.contains('arrastando'))return;
   el.classList.remove('lembrete-pisca');void el.offsetWidth;
   el.classList.add('lembrete-pisca');
   setTimeout(function(){el.classList.remove('lembrete-pisca');},2100);
  },ms);});}
function limparLembreteAnterior(){
 ui.anteriorLembreteChave=null;
 (ui.anteriorLembreteTimers||[]).forEach(clearTimeout);
 ui.anteriorLembreteTimers=[];}
/* v51/v56: a janela de Nova partida e a informação
   “Sua vez”/“Vez de NOME” só aparecem depois que as animações
   dos pinguins terminam (salvar, perder um/dois e a perda
   ainda na fila atrás do salvar). Partida restaurada já no
   fim, sem animação rodando, mostra a janela na hora. */
function animacaoPinguimRodando(){
 var agora=Date.now();
 return !!ui.pinguimAtivo||ui.pinguimFila.length>0||
  !!(ui.salvaPinguim&&ui.salvaPinguim.ate>agora)||
  !!(ui.perdaPinguim&&ui.perdaPinguim.ate>agora)||
  !!(ui.perdaDois&&ui.perdaDois.ate>agora);}
/* v45: aves do logo nas imagens do Alexandre (prévia
   preview-passaros-sua-vez-6 aprovada). Na minha vez, texto e
   ave são camadas da mesma caixa 900x420 — periquito, pavão,
   tucano, corujas e cartola em cima do Z; flamingo e águia na
   lateral do Z — e só a palavra “SUA VEZ” pisca, a ave fica
   parada. Esperando, “VEZ DE NOME” não pisca e a ave fica na
   linha da escrita, colada ao nome (1,5px de respiro), com os
   pés do pavão na linha e o tucano no tamanho da prévia. */
function aveChave(ave){return BIRDS.indexOf(ave)>=0?ave:'periquito';}
function aveImg(ave,recorte){
 var chave=aveChave(ave);
 var nome='ave'+chave.charAt(0).toUpperCase()+chave.slice(1)+
  (recorte?'Recorte':'');
 return cartasImg()[nome]||'';}
/* v89: caixa da ave na prancha 900x420 (bbox de cada camada),
   pra ave animar na mesma caixa/âncora da pose de repouso */
var VEZ_CAIXA={periquito:[577,79,152,168],pavao:[592,43,193,273],
 tucano:[514,83,266,169],corujas:[600,77,133,166],
 cartola:[556,89,223,228],aguia:[659,165,180,241],
 flamingo:[681,119,149,274]};
function personagemDaAve(ave){return ave==='corujas'?'coruja':aveChave(ave);}
function vezLogoHtml(minha,nome,ave){
 var chave=aveChave(ave),cx=VEZ_CAIXA[chave];
 if(minha)return '<span class="vez-logo sua-vez" role="img" '+
  'aria-label="Sua vez"><img class="vez-texto" src="'+
  (cartasImg().suaVezTexto||'')+'" alt="" draggable="false">'+
  aveHtml(personagemDaAve(chave),'vez-ave').replace('class="ave-wrap',
  'style="left:'+(cx[0]/9)+'%;top:'+(cx[1]/4.2)+'%;width:'+(cx[2]/9)+
  '%;height:'+(cx[3]/4.2)+'%" class="ave-wrap')+'</span>';
 var texto='VEZ DE '+String(nome||'?').toUpperCase();
 return '<span class="vez-logo esperando" role="img" aria-label="'+
  esc('Vez de '+(nome||'?'))+'" style="--vez-chars:'+texto.length+'">'+
  '<span class="vez-esperando-txt">'+esc(texto)+'</span>'+
  aveHtml(personagemDaAve(chave),'vez-esperando-ave '+chave)+'</span>';}
/* v89: movimento da ave do indicador a cada 10s; trocar de
   turno (chave nova) reinicia o intervalo */
function ligarAnimacaoIndicador(chave){
 if(ui.indicadorChave===chave&&ui.indicadorTimer)return;
 if(ui.indicadorTimer)clearInterval(ui.indicadorTimer);
 ui.indicadorChave=chave;ui.indicadorTimer=null;
 if(!chave||movimentoReduzido())return;
 ui.indicadorTimer=setInterval(function(){
  if(document.hidden)return;
  tocarSprite(document.querySelector('.vez-logo .ave-wrap'));},10000);}
function renderMesa(){var vReal=ui.view;if(!vReal)return renderHome();pararTimersInicio();
 var v=vReal;
 var minhaVez=vReal.currentId===ui.myId&&vReal.phase==='playing'&&!vReal.pending;
 var pendenteRealMeu=vReal.pending&&vReal.pending.playerId===ui.myId;
 var pendenteMeu=v.pending&&v.pending.playerId===ui.myId;
 var atual=v.players.filter(function(p){return p.id===v.currentId;})[0];
 var eu=v.players.filter(function(p){return p.id===ui.myId;})[0];
 var html='<main class="tela mesa">'+headerHtml(
  '<button class="btn-pequeno" data-action="placar">Placar</button>',v.round)+
  contagensHtml(v)+
  '<div class="linha-pinguins">'+(function(){
   var dois=ui.perdaDois;
   if(dois&&eu&&dois.ate>Date.now()){
    var atrasoD=Math.max(0,(Date.now()-dois.inicio)/1000);
    /* quem perdeu: o pinguim que restava no topo some aos
       poucos até zerar; quem venceu: os do topo dão pulinhos
       na fase 2 (v31, delay negativo: redesenho não reinicia) */
    if(dois.eu)return pinguinsHtml(eu.color,dois.antes,'','topo-some-dois',
     'animation-delay:-'+atrasoD.toFixed(3)+'s');
    if(eu.penguins>0)return '<span class="topo-pula-wrap" '+
     'style="animation-delay:-'+atrasoD.toFixed(3)+'s">'+
     pinguinsHtml(eu.color,eu.penguins)+'</span>';}
   var perda=ui.perdaPinguim;
   if(perda&&perda.eu&&eu&&eu.penguins===perda.depois&&
      perda.ate>Date.now()){
    var atraso=Math.max(0,(Date.now()-perda.inicio)/1000);
    return pinguinsHtml(eu.color,perda.antes,'','topo-some',
     'animation-delay:-'+atraso.toFixed(3)+'s');}
   if(perda&&!perda.eu&&eu&&eu.penguins>0&&perda.ate>Date.now()){
    /* v35: quem não perdeu — só o pinguim da DIREITA do topo
       gira uma vez no eixo vertical; o da esquerda fica parado
       (com 1 pinguim só, ele é o da direita e gira) */
    var atrasoG=Math.max(0,(Date.now()-perda.inicio)/1000);
    return (eu.penguins>1?pinguinsHtml(eu.color,eu.penguins-1):'')+
     pinguimGiroHtml(eu.color,'topo-giro topo-gira-direita'+
      (eu.penguins>1?' menor':''),atrasoG);}
   var salva=ui.salvaPinguim;
   if(salva&&salva.eu&&eu&&eu.penguins>0&&salva.ate>Date.now()){
    var atrasoS=Math.max(0,(Date.now()-salva.inicio)/1000);
    return (eu.penguins>1?pinguinsHtml(eu.color,eu.penguins-1):'')+
     pinguimGiroHtml(eu.color,'topo-giro'+(eu.penguins>1?' menor':''),atrasoS);}
   return pinguinsHtml(eu?eu.color:null,eu?eu.penguins:0);})()+'</div>'+
  '<div class="vez-linha">'+(v.phase==='playing'&&!maoInicialAtiva()&&!animacaoPinguimRodando()&&!replayTesteAtivo()
    ?(minhaVez||pendenteRealMeu?vezLogoHtml(true,null,eu?eu.bird:null)
      :vezLogoHtml(false,atual?atual.name:'?',atual?atual.bird:null))
    :'')+'</div>';
 /* centro limpo: sem quadrado nem texto. Bando atual na frente
    em leque (o meu um pouquinho inclinado pra esquerda); ao
    recolher, o superado fica à direita e um pouco acima, com
    boa parte visível — só um pedacinho do canto inferior
    esquerdo tampado pelo bando novo (v18) */
 html+='<section class="centro-mesa">';
 if(v.active){var dono=v.players.filter(function(p){return p.id===v.active.ownerId;})[0];
  var bandoMeu=v.active.ownerId===ui.myId;
  if(bandoMeu)dono=null; /* minhas cartas: sem meu nome no rótulo (v18) */
  /* v52: o superado fica visível à direita também enquanto o
     OPONENTE decide (as cartas já estavam públicas na mesa);
     só o meu é arrastável */
  var pendenteColeta=v.pending&&v.pending.kind==='collect';
  var nAnterior=pendenteColeta?v.pending.cards.length:0;
  var geoBandos=geometriaBandos(v.active.cards.length,nAnterior,
   larguraTelaMesa(),alturaJanela(),
   (v.discard.length||pendenteColeta)&&escalaAtual()>1.15
    ?88*escalaAtual():0);
  /* v52: durante o voo do oponente, os reais ficam ocultos até
     os clones pousarem (redesenho no meio não duplica) */
  var ocultando=ui.animOponenteOcultando.filter(
   function(o){return o.ate>Date.now();});
  var ocultarAtual=ocultando.some(function(o){
   return o.tipo==='jogou'&&o.activeUids===uidsCartas(v.active.cards);});
  var ocultarAnterior=pendenteColeta&&ocultando.some(function(o){
   return o.tipo==='jogou'&&
    o.anteriorUids===uidsCartas(v.pending.cards);});
  var rotulo=rotuloBandoHtml(dono,
   geoBandos.deslocamentoAtual);
  if(ocultarAtual)rotulo=rotulo.replace('class="bando-rotulo"',
   'class="bando-rotulo animando-entrada"');
  html+=rotulo+
   '<div class="bando-wrap" style="height:'+geoBandos.alturaWrap.toFixed(1)+'px">';
  if(nAnterior)
   html+=bandoLequeHtml(v.pending.cards,'bando-anterior'+
    (pendenteMeu?'':' de-oponente')+
    (ocultarAnterior?' animando-entrada':''),
    pendenteMeu&&!replayTesteAtivo()?'data-arrastar-anterior="1" title="Arraste pra sua mão"':'',
    geoBandos.anterior,'right:'+geoBandos.direitaAnterior.toFixed(1)+'px');
  html+=bandoLequeHtml(v.active.cards,'bando-atual'+(bandoMeu?' meu':'')+
   (ocultarAtual?' animando-entrada':''),'',
   geoBandos.atual,'left:calc(50% + '+
   geoBandos.deslocamentoAtual.toFixed(1)+'px)')+'</div>';}
 var podeComprar=minhaVez&&!!vReal.active&&!replayTesteAtivo();
 /* descarte na região superior (v16): arrastar pra descartar é
    pra cima, longe da mão — não confunde com recolher pra mão */
 var chaveSutil=(pendenteMeu&&!v.discard.length)?v.round+':'+
  v.pending.kind+':'+
  v.pending.cards.map(function(c){return c.value;}).join(',')+':'+
  (v.active?v.active.ownerId+'/'+v.active.value+'/'+v.active.cards.length:''):null;
 var ocultarPilha=ui.animOponenteOcultando.some(function(o){
  return (o.tipo==='descartouAnterior'||o.tipo==='bandoDescarte')&&
   o.ate>Date.now()&&o.discardLength===v.discard.length&&
   uidsCartas(v.discard.slice(-o.discardUids.split(',').length))===
    o.discardUids;});
 html+=(v.discard.length?'<button class="pilha pilha-descarte'+
   (ocultarPilha?' animando-entrada':'')+'" data-action="descarte" aria-label="Descarte">'+
   cartaHtml(v.discard[v.discard.length-1])+'</button>'
   :(pendenteMeu?'<span class="pilha pilha-descarte descarte-alvo'+
     (ui.descarteSutilMostrou&&ui.descarteSutilChave===chaveSutil?' mostra':'')+
     '" aria-hidden="true">'+
     '<span class="carta descarte-vazio-rotulo">descarte</span></span>':''));
 html+='<div class="pilhas"><button class="pilha baralho-btn'+(podeComprar?' pode':'')+
  '" data-action="comprar"'+(podeComprar?'':' disabled')+
  ' aria-label="Comprar do baralho"><span class="baralho-pilha" id="baralho-pilha">'+
  cartaHtml(null)+'</span></button></div></section>';
 /* v35/v51: roundEnd sem tela nem botão — a animação de perder um
    pinguim roda para todos e a próxima rodada começa sozinha
    (agendarNovaRodadaAutomatica). Só o fim de partida mantém
    a tela com Nova partida. */
 if(v.phase==='matchEnd'&&!animacaoPinguimRodando()&&!replayTesteAtivo()){
  var ml=v.players.filter(function(p){return p.id===v.matchLoserId;})[0];
  var vencedorUnico=v.players.length===2?
   v.players.filter(function(p){return p.id!==v.matchLoserId;})[0]:null;
  html+='<section class="fim placar-final"><h2>Placar final</h2><p>'+
   (vencedorUnico?nomeDeHtml(vencedorUnico)+' venceu!'
    :'Todos os outros vencem juntos!')+'</p><ul class="final-jogadores">'+
   v.players.map(function(p){var info=playerColorInfo(p.color);
    var perdeu=p.id===v.matchLoserId;
    return '<li class="'+(perdeu?'perdeu-ultimo':'')+'">'+
     '<span class="placar-avatar" style="--cor-personagem:'+info.hex+'">'+
     aveHtml(info.id,'placar-ave')+'</span>'+
     '<span class="final-nome">'+nomeDeHtml(p,true)+
     (perdeu?'<span class="final-perdeu">Perdeu o último pinguim</span>'
      :'<span class="final-salvos">'+p.penguins+
       (p.penguins===1?' pinguim salvo':' pinguins salvos')+'</span>')+
     '</span>'+
     '<span class="final-pinguins">'+
     (p.penguins?pinguinsHtml(p.color,p.penguins,'mini')
      :'<span class="final-selo-perdeu">Perdeu</span>')+'</span>'+
     '</li>';}).join('')+'</ul>'+
   '<button class="btn-grande criar" data-action="nova-partida">Nova partida</button></section>';
 }
 /* pendente: inserir ou descartar */
 if(v.pending&&!pendenteMeu){var pp=v.players.filter(function(p){return p.id===v.pending.playerId;})[0];
  html+='<p class="aguardando">Aguardando '+nomeDeHtml(pp,true)+' decidir…</p>';}
 /* mão fixa, sem reorganizar */
 html+='<section class="mao-area"><div class="marca-insercao" id="marca-insercao"></div>';
 if(pendenteMeu&&v.pending.kind!=='collect'&&v.pending.cards[0]){
  /* redesenho não reinicia a entrada da comprada: o atraso
     negativo continua a animação de onde ela estava */
  var chaveComprada=v.round+':'+v.pending.kind+':' +
   (v.pending.cards[0].uid||v.pending.cards[0].value);
  if(ui.compradaAnimChave!==chaveComprada){
   ui.compradaAnimChave=chaveComprada;
   ui.compradaAnimInicio=Date.now();}
  var atrasoComprada=Math.min(650,Date.now()-ui.compradaAnimInicio);
  html+='<div class="carta-comprada" '+(replayTesteAtivo()?'':'data-arrastar-comprada="1" ')+
   'style="animation-delay:-'+atrasoComprada+'ms">'+
   cartaHtml(v.pending.cards[0])+'</div>';}
 html+='<div class="mao">';
 var hand=v.you?v.you.hand:[];
 var geoMao=geometriaMao(Math.max(1,hand.length),larguraTelaMesa(),
  alturaJanela());
 hand.forEach(function(c,i){
  var meio=(hand.length-1)/2,frac=meio?(i-meio)/meio:0;
  html+=cartaHtml(c,{classe:(ui.selecionadas.indexOf(i)>=0?'sel':''),
   attrs:'data-action="carta" data-i="'+i+'"',
   style:'width:'+geoMao.largura.toFixed(1)+'px;'+
    (i?'margin-left:'+(-(geoMao.largura-geoMao.passo)).toFixed(1)+'px;':'margin-left:0;')+
    '--rot:'+(frac*geoMao.angTotal/2).toFixed(1)+'deg;--dy:'+
    Math.round(frac*frac*14)+'px;z-index:'+
    (ui.selecionadas.indexOf(i)>=0?30:i+1)});});
 if(!hand.length)html+='<p class="mao-vazia">Sem cartas na mão</p>';
 html+='</div></section>';
 html+='</main>';
 $app.innerHTML=html;atualizarBolinhaStatus();
 ligarAnimacaoIndicador(v.phase==='playing'&&!maoInicialAtiva()&&
  !animacaoPinguimRodando()&&!replayTesteAtivo()
  ?(v.round+':'+v.currentId+':'+(atual?atual.bird:'')+':'+(minhaVez||pendenteRealMeu?'eu':'outro')):null);
 if(chaveSutil)agendarDescarteSutil(chaveSutil);
 else{ui.descarteSutilChave=null;ui.descarteSutilMostrou=false;
  if(ui.descarteSutilTimer){clearTimeout(ui.descarteSutilTimer);
   ui.descarteSutilTimer=null;}}
 if(pendenteMeu&&v.pending.kind==='collect')
  agendarLembreteAnterior(v.round+':collect:'+
   v.pending.cards.map(function(c){return c.value;}).join(',')+':' +
   (v.active?v.active.ownerId+'/'+v.active.value+'/'+v.active.cards.length:''));
 else limparLembreteAnterior();
 executarAnimacoesOponente();aplicarMaoInicial();tentarAvisoMinhaVez();}
function render(){aplicarEscala();
 if(!ui.view){renderHome();return;}
 if(ui.view.phase==='lobby'&&ui.viewFimSegurada&&
    animacaoPinguimRodando()){
  var viewLobby=ui.view;ui.view=ui.viewFimSegurada;
  try{renderMesa();}finally{ui.view=viewLobby;}
  return;}
 if(ui.view.phase==='lobby')ui.viewFimSegurada=null;
 if(ui.view.phase==='lobby')renderLobby();else renderMesa();}
function openPlacar(){var v=ui.view;if(!v)return;
 openModal('<h2>Placar</h2><ul class="jogadores">'+v.players.map(function(p){
  return '<li><span class="placar-avatar" style="--cor-personagem:'+playerColorInfo(p.color).hex+'">'+aveHtml(playerColorInfo(p.color).id,'placar-ave')+'</span><span class="placar-info">'+nomeDeHtml(p,true)+
  '<small class="placar-status">'+
  (p.penguins?pinguinsHtml(p.color,p.penguins,'mini'):'sem pinguim')+
  (p.penguins<2?' <span class="perdeu">perdeu '+(2-p.penguins)+'</span>':'')+
  ' · '+p.handCount+(p.handCount===1?' carta':' cartas')+
  (p.out?' · saiu da rodada':'')+'</small></span></li>';}).join('')+'</ul><p class="placar-regra">Quem ficar por último com cartas perde um pinguim. Perder os dois perde o jogo.</p>'+'<button class="botao fantasma" data-action="fechar-modal">Fechar</button>','placar');}
/* Descarte à frente (v13): mesma animação das cartas de fora
   da Panela no Pipoca (foraFrenteHtml/animarAberturaFora) —
   fundo apagado, cartas nascem pequenas embaixo no centro
   (scale .52, opacity 0) e abrem em leque igual ao da mão,
   .48s cubic-bezier(.22,1.15,.36,1) com atraso de 45ms por
   carta. Descarte grande abre em fileiras de até 8, cada uma
   em leque, pra continuar legível. Tocar fecha. */
function geometriaLequeDescarte(n,cartaW){
 var meio=(n-1)/2,largura=Math.min(larguraJanela(),520*escalaAtual())-24;
 var passoAng=n>1?Math.min(5.5,22/(n-1)):0;
 var angMax=Math.abs(meio)*passoAng;
 var giro=0.62*(cartaW*558/360)*Math.sin(angMax*Math.PI/180);
 var passo=0;
 if(n>1){var cabe=(largura/2-4-cartaW/2-giro)/Math.abs(meio);
  passo=Math.max(18,Math.min(46,cabe));}
 return {meio:meio,passo:passo,passoAng:passoAng};}
function posicaoLequeDescarte(i,n,cartaW){
 var g=geometriaLequeDescarte(n,cartaW),d=i-g.meio;
 var sobe=Math.abs(d)*Math.abs(d)*2.2;
 return 'translateX(calc(-50% + '+(d*g.passo).toFixed(1)+
  'px)) translateY('+(-sobe).toFixed(1)+'px) rotate('+
  (d*g.passoAng).toFixed(1)+'deg)';}
function openDescarte(){var v=ui.view;if(!v)return;
 fecharDescarte(true);
 var cartas=v.discard,fileiras=[];
 for(var k=0;k<cartas.length;k+=8)fileiras.push(cartas.slice(k,k+8));
 var nFil=Math.max(fileiras.length,1);
 var escD=escalaAtual();
 var cartaW=Math.min(larguraJanela()*0.26*escD,112*escD,
  alturaJanela()*(nFil>3?0.085:nFil>2?0.10:nFil>1?0.13:0.17)*escD);
 var corpo=fileiras.length?fileiras.map(function(fil,f){
  return '<div class="descarte-fileira">'+fil.map(function(c,i){
   var d=i-(fil.length-1)/2;
   var inicial='transition:none;opacity:0;transform:'+
    'translateX(calc(-50% + '+(d*10).toFixed(1)+
    'px)) translateY(86px) rotate('+(d*3).toFixed(1)+
    'deg) scale(.52)';
   return cartaHtml(c,{classe:'descarte-frente-carta',
    attrs:'data-i="'+i+'" data-n="'+fil.length+
     '" data-atraso="'+(f*90+i*45)+'"',
    style:inicial+';z-index:'+(10+i)});}).join('')+'</div>';
 }).join(''):'<p class="descarte-vazio">Descarte vazio.</p>';
 var el=document.createElement('div');
 el.className='descarte-frente';el.id='descarte-frente';
 el.setAttribute('data-action','fechar-descarte');
 el.setAttribute('role','dialog');
 el.setAttribute('aria-label','Cartas do descarte');
 el.innerHTML='<div class="descarte-dica">Descarte · '+
  cartas.length+'</div><div class="descarte-fileiras" style="--desc-w:'+
  cartaW.toFixed(0)+'px">'+corpo+'</div>';
 document.body.appendChild(el);
 ui.descarteAberto=true;ui.descarteAnimou=false;
 requestAnimationFrame(function(){el.classList.add('aberta');});
 animarAberturaDescarte(cartaW);}
function animarAberturaDescarte(cartaW){
 if(!ui.descarteAberto||ui.descarteAnimou)return;
 ui.descarteAnimou=true;
 var els=document.querySelectorAll('.descarte-frente-carta');
 var reduzido=window.matchMedia&&
  matchMedia('(prefers-reduced-motion: reduce)').matches;
 requestAnimationFrame(function(){
  requestAnimationFrame(function(){
   Array.prototype.forEach.call(els,function(el){
    var i=+el.getAttribute('data-i'),n=+el.getAttribute('data-n');
    var atraso=+el.getAttribute('data-atraso');
    el.style.transition=reduzido?'none':
     'transform .48s cubic-bezier(.22,1.15,.36,1) '+atraso+
     'ms,opacity .3s ease '+atraso+'ms';
    el.style.opacity='1';
    el.style.transform=posicaoLequeDescarte(i,n,cartaW);});
  });});}
function fecharDescarte(imediato){
 var el=document.getElementById('descarte-frente');
 ui.descarteAberto=false;ui.descarteAnimou=false;
 if(!el)return;
 if(imediato){el.remove();return;}
 el.classList.remove('aberta');
 setTimeout(function(){if(el.parentNode)el.remove();},360);}

/* ---------- v26: vídeo "como jogar" dentro do jogo ----------
   Igual ao Sea Salt: o vídeo (720x1280, 1min51s, ~6,9MB) vai
   embutido em base64 em 8 arquivos separados
   (video-parte-1.js … video-parte-8.js, ~1,15MB cada — um
   arquivo só estourava o limite de tamanho do push), baixados
   em sequência SOB DEMANDA só quando a pessoa toca em
   "Ver o vídeo" — a página do jogo continua leve. Mostra
   "Preparando o vídeo… X%" enquanto baixa; depois toca de blob.
   Tela cheia, sem lista de capítulos: setas simples de pontas
   abertas nas laterais trocam de capítulo; dois toques rápidos
   numa metade voltam ou avançam 10s; toque no centro
   pausa/toca. Abrir/fechar não perde estado da partida; o som
   só existe com o vídeo aberto. */
var VIDEO_CAPITULOS = [
 { titulo: 'Abertura', tempo: 0 },
 { titulo: 'O objetivo', tempo: 7.47 },
 { titulo: 'Sua mão e o bando', tempo: 20.86 },
 { titulo: 'Mais forte', tempo: 34.81 },
 { titulo: 'Recolher ou descartar', tempo: 47.34 },
 { titulo: 'Passar é comprar', tempo: 59.28 },
 { titulo: 'Fim da rodada', tempo: 73.69 },
 { titulo: 'Mexendo na tela', tempo: 84.85 },
 { titulo: 'Jogar junto', tempo: 100.87 }
];
var VIDEO_DURACAO = 111.28;
function videoTempoTexto(segundos) {
  var total = Math.max(0, Math.floor(segundos || 0));
  var min = Math.floor(total / 60);
  var seg = total % 60;
  return min + ':' + (seg < 10 ? '0' : '') + seg;
}
function videoCapituloAtual(tempo) {
  var atual = 0;
  VIDEO_CAPITULOS.forEach(function (cap, i) {
    if (tempo >= cap.tempo) atual = i;
  });
  return atual;
}
/* destino da seta: direita = próximo capítulo (-1 no último, não
   faz nada); esquerda = início do capítulo atual se já passou de
   3s dele, senão o anterior (no primeiro, o próprio início) */
function videoCapituloDestino(tempo, delta) {
  var atual = videoCapituloAtual(tempo);
  if (delta > 0) {
    return atual < VIDEO_CAPITULOS.length - 1 ? atual + 1 : -1;
  }
  if (tempo - VIDEO_CAPITULOS[atual].tempo > 3) return atual;
  return Math.max(0, atual - 1);
}
function videoSetaSvg(esquerda) {
  return '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<polyline points="' + (esquerda ? '32,5 18,24 32,43' :
      '16,5 30,24 16,43') + '"/></svg>';
}
function videoFecharHtml() {
  return '<button class="video-fechar" type="button" ' +
    'data-action="fechar-modal" aria-label="Fechar o vídeo">✕</button>';
}
function videoJogadorHtml() {
  return '<div class="video-jogador">' +
    '<video class="video-jogador-video" playsinline preload="auto" ' +
    'aria-label="Vídeo animado de como jogar Pipoca"></video>' +
    '<div class="video-veu" aria-hidden="true"></div>' +
    '<button class="video-toque" type="button" ' +
    'aria-label="Tocar ou pausar o vídeo"></button>' +
    '<span class="video-capitulo-nome" aria-hidden="true"></span>' +
    '<button class="video-seta video-seta-esq" type="button" ' +
    'data-video-capitulo="-1" aria-label="Capítulo anterior">' +
    videoSetaSvg(true) + '</button>' +
    '<button class="video-seta video-seta-dir" type="button" ' +
    'data-video-capitulo="1" aria-label="Próximo capítulo">' +
    videoSetaSvg(false) + '</button>' +
    '<span class="video-feedback esq" aria-hidden="true">−10s</span>' +
    '<span class="video-feedback dir" aria-hidden="true">+10s</span>' +
    videoFecharHtml() +
    '<span class="video-play-icone" aria-hidden="true">▶</span>' +
    '<div class="video-baixo">' +
    '<span class="video-tempo">0:00 / ' + videoTempoTexto(VIDEO_DURACAO) +
    '</span>' +
    '<input class="video-progresso" type="range" min="0" max="' +
    VIDEO_DURACAO + '" step="0.1" value="0" ' +
    'aria-label="Progresso do vídeo">' +
    '</div></div>';
}
function videoPreparandoHtml(pct) {
  return '<div class="video-jogador video-espera">' +
    videoFecharHtml() +
    '<p class="video-preparando" role="status">Preparando o vídeo… ' +
    '<span class="video-preparando-pct">' + pct + '%</span></p>' +
    '<div class="video-preparando-trilho"><span class="video-preparando-barra" ' +
    'style="width:' + pct + '%"></span></div></div>';
}
function videoErroHtml() {
  return '<div class="video-jogador video-espera">' +
    videoFecharHtml() +
    '<p class="legenda">Não consegui preparar o vídeo agora. ' +
    'Confira a conexão e tente de novo.</p>' +
    '<button class="botao" type="button" ' +
    'data-action="video-tentar-de-novo">Tentar de novo</button></div>';
}
function mostrarFeedbackVideo(lado) {
  var fb = $modal.querySelector('.video-feedback.' +
    (lado < 0 ? 'esq' : 'dir'));
  if (!fb) return;
  fb.classList.add('visivel');
  clearTimeout(ui.videoFeedbackTimer);
  ui.videoFeedbackTimer = setTimeout(function () {
    fb.classList.remove('visivel');
  }, 700);
}
function mostrarNomeCapituloVideo(indice) {
  var nome = $modal.querySelector('.video-capitulo-nome');
  if (!nome || !VIDEO_CAPITULOS[indice]) return;
  nome.textContent = VIDEO_CAPITULOS[indice].titulo;
  nome.classList.add('visivel');
  clearTimeout(ui.videoCapituloTimer);
  ui.videoCapituloTimer = setTimeout(function () {
    nome.classList.remove('visivel');
  }, 1800);
}
function ligarVideoJogador() {
  var video = $modal.querySelector('video.video-jogador-video');
  if (!video || video.dataset.ligado) return;
  video.dataset.ligado = '1';
  var icone = $modal.querySelector('.video-play-icone');
  var tempo = $modal.querySelector('.video-tempo');
  var progresso = $modal.querySelector('.video-progresso');
  function duracaoVideo() {
    return isFinite(video.duration) && video.duration > 0
      ? video.duration : VIDEO_DURACAO;
  }
  function atualizar() {
    var duracao = duracaoVideo();
    if (tempo) tempo.textContent = videoTempoTexto(video.currentTime) +
      ' / ' + videoTempoTexto(duracao);
    if (progresso && document.activeElement !== progresso) {
      progresso.max = duracao;
      progresso.value = video.currentTime;
    }
    if (icone) icone.classList.toggle('visivel', video.paused);
  }
  function alternarPlay() {
    if (video.paused) {
      var promessa = video.play();
      if (promessa && promessa.catch) promessa.catch(function () {});
    } else video.pause();
  }
  function saltar(delta) {
    video.currentTime = Math.max(0,
      Math.min(duracaoVideo(), video.currentTime + delta));
    mostrarFeedbackVideo(delta);
    atualizar();
  }
  /* setas: um toque troca de capítulo, sem conflito com o salto */
  $modal.querySelectorAll('[data-video-capitulo]').forEach(function (el) {
    el.addEventListener('click', function () {
      var delta = Number(el.getAttribute('data-video-capitulo')) || 0;
      var destino = videoCapituloDestino(video.currentTime, delta);
      if (destino < 0) return; /* último capítulo: direita não passa */
      video.currentTime = VIDEO_CAPITULOS[destino].tempo;
      mostrarNomeCapituloVideo(destino);
      var promessa = video.play();
      if (promessa && promessa.catch) promessa.catch(function () {});
      atualizar();
    });
  });
  /* toque na tela: centro pausa/toca na hora; dois toques rápidos
     na metade direita avançam 10s, na esquerda voltam 10s; um
     toque só na lateral pausa/toca após a janela do duplo toque */
  var toque = $modal.querySelector('.video-toque');
  if (toque) {
    toque.addEventListener('click', function (ev) {
      var caixa = toque.getBoundingClientRect();
      var x = caixa.width > 0
        ? (ev.clientX - caixa.left) / caixa.width : 0.5;
      var lado = x < 0.4 ? -1 : (x > 0.6 ? 1 : 0);
      var agora = Date.now();
      if (!lado) {
        clearTimeout(ui.videoToqueTimer);
        ui.videoToqueLado = null;
        alternarPlay();
        return;
      }
      if (ui.videoToqueLado === lado &&
          agora - (ui.videoToqueQuando || 0) < 350) {
        clearTimeout(ui.videoToqueTimer);
        ui.videoToqueLado = null;
        saltar(lado * 10);
        return;
      }
      ui.videoToqueLado = lado;
      ui.videoToqueQuando = agora;
      clearTimeout(ui.videoToqueTimer);
      ui.videoToqueTimer = setTimeout(function () {
        ui.videoToqueLado = null;
        if (ui.videoAberto && document.contains(video)) alternarPlay();
      }, 350);
    });
  }
  if (progresso) {
    progresso.addEventListener('input', function () {
      video.currentTime = Number(progresso.value) || 0;
      atualizar();
    });
  }
  video.addEventListener('timeupdate', atualizar);
  video.addEventListener('loadedmetadata', atualizar);
  video.addEventListener('play', atualizar);
  video.addEventListener('pause', atualizar);
  video.addEventListener('ended', atualizar);
  atualizar();
}
function videoBlobUrlDeBase64(b64) {
  var binario = atob(b64);
  var bytes = new Uint8Array(binario.length);
  for (var i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
}
var VIDEO_PARTES = 8;
/* tamanhos dos arquivos video-parte-N.js, para o progresso somado */
var VIDEO_PARTES_BYTES = [1148212, 1148212, 1148212, 1148212, 1148212, 1148212, 1148212, 1148212];
function baixarVideoParte(indice, aoFracao) {
  return fetch('video-parte-' + (indice + 1) + '.js?v=27')
    .then(function (resp) {
      if (!resp.ok) {
        throw new Error('video-parte-' + (indice + 1) + ' ' + resp.status);
      }
      if (!resp.body || !resp.body.getReader) {
        return resp.text().then(function (texto) {
          aoFracao(1);
          return texto;
        });
      }
      var leitor = resp.body.getReader();
      var pedacos = [];
      var recebido = 0;
      var esperado = VIDEO_PARTES_BYTES[indice] || 0;
      function ler() {
        return leitor.read().then(function (resultado) {
          if (resultado.done) {
            aoFracao(1);
            return new Blob(pedacos).text();
          }
          pedacos.push(resultado.value);
          recebido += resultado.value.length;
          if (esperado > 0) {
            aoFracao(Math.min(1, recebido / esperado));
          }
          return ler();
        });
      }
      return ler();
    })
    .then(function (texto) {
      var script = document.createElement('script');
      script.textContent = texto;
      document.body.appendChild(script);
      script.remove();
      if (!window.NANATORIDORI_VIDEO_PARTES ||
          typeof window.NANATORIDORI_VIDEO_PARTES[indice] !== 'string' ||
          !window.NANATORIDORI_VIDEO_PARTES[indice]) {
        throw new Error('video-parte-' + (indice + 1) + ' vazia');
      }
    });
}
function baixarVideoDados(aoProgresso) {
  if (window.NANATORIDORI_VIDEO_B64) {
    return Promise.resolve(window.NANATORIDORI_VIDEO_B64);
  }
  /* partes em sequência, progresso somado de todas */
  var cadeia = Promise.resolve();
  for (var i = 0; i < VIDEO_PARTES; i++) {
    (function (indice) {
      cadeia = cadeia.then(function () {
        return baixarVideoParte(indice, function (fracao) {
          aoProgresso(Math.min(99, Math.floor(
            (indice + fracao) / VIDEO_PARTES * 100)));
        });
      });
    })(i);
  }
  return cadeia.then(function () {
    var partes = window.NANATORIDORI_VIDEO_PARTES || [];
    for (var j = 0; j < VIDEO_PARTES; j++) {
      if (typeof partes[j] !== 'string' || !partes[j]) {
        throw new Error('video-parte-' + (j + 1) + ' faltando');
      }
    }
    window.NANATORIDORI_VIDEO_B64 = partes.join('');
    window.NANATORIDORI_VIDEO_PARTES = null; /* libera as partes, fica o todo */
    aoProgresso(100);
    return window.NANATORIDORI_VIDEO_B64;
  }).catch(function (erro) {
    /* erro em qualquer parte: limpa para o "Tentar de novo"
       baixar tudo de novo, sem reaproveitar parte quebrada */
    window.NANATORIDORI_VIDEO_PARTES = null;
    window.NANATORIDORI_VIDEO_B64 = null;
    throw erro;
  });
}
function abrirVideo(forcar) {
  ui.videoAberto = true;
  if (ui.videoBlobUrl && !forcar) {
    openModal(videoJogadorHtml(), 'modal-video');
    ui.videoAberto = true;
    var videoPronto = $modal.querySelector('video.video-jogador-video');
    if (videoPronto) {
      videoPronto.src = ui.videoBlobUrl;
      ligarVideoJogador();
      var promessaPronta = videoPronto.play();
      if (promessaPronta && promessaPronta.catch) {
        promessaPronta.catch(function () {});
      }
    }
    return;
  }
  openModal(videoPreparandoHtml(0), 'modal-video');
  ui.videoAberto = true;
  if (!ui.videoCarregando || forcar) {
    ui.videoCarregando = baixarVideoDados(function (pct) {
      var pctEl = $modal.querySelector('.video-preparando-pct');
      var barra = $modal.querySelector('.video-preparando-barra');
      if (pctEl) pctEl.textContent = pct + '%';
      if (barra) barra.style.width = pct + '%';
    }).then(function (b64) {
      ui.videoBlobUrl = videoBlobUrlDeBase64(b64);
      ui.videoCarregando = null;
      return ui.videoBlobUrl;
    }).catch(function (erro) {
      ui.videoCarregando = null;
      throw erro;
    });
  }
  ui.videoCarregando.then(function () {
    if (!ui.videoAberto) return;
    openModal(videoJogadorHtml(), 'modal-video');
    ui.videoAberto = true;
    var video = $modal.querySelector('video.video-jogador-video');
    if (video) {
      video.src = ui.videoBlobUrl;
      ligarVideoJogador();
      var promessa = video.play();
      if (promessa && promessa.catch) promessa.catch(function () {});
    }
  }).catch(function () {
    if (!ui.videoAberto) return;
    openModal(videoErroHtml(), 'modal-video');
    ui.videoAberto = true;
  });
}
/* Como jogar dinâmico (v25, no padrão Pipoca/Sea Salt): duas
   abas, cada passo com painel de desenho grande — cartas reais
   do jogo em leque, setas e pinguins — e título + tópicos
   curtos. Regras também em passos visuais, não só texto. */
function comoCartaHtml(valor,classe){
 var src=valor==='verso'?cartasImg().verso:cartasImg()[String(valor)];
 return '<img class="como-carta '+(classe||'')+'" src="'+src+
  '" alt="" draggable="false">';}
function comoSetaHtml(classe){
 return '<span class="como-seta '+(classe||'')+'" aria-hidden="true">'+
  '<svg viewBox="0 0 30 52"><path d="M8 48 Q 4 24 17 8 '+
  'M9 15 L18 5 L25 16" fill="none" stroke="currentColor" '+
  'stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'+
  '</svg></span>';}
function comoPassoHtml(desenho,titulo,itens){
 return '<div class="como-passo"><div class="como-desenho" '+
  'aria-hidden="true">'+desenho+'</div><div class="como-texto"><h3>'+
  titulo+'</h3><ul>'+itens.map(function(item){
   return '<li>'+item+'</li>';}).join('')+'</ul></div></div>';}
function comoLequeHtml(valores,classe){
 return '<span class="como-leque '+(classe||'')+'">'+valores.map(
  function(v,i){var meio=(valores.length-1)/2;
   return comoCartaHtml(v,'leque-carta'+(v&&v.sel?' sel':''));
  }).join('')+'</span>';}
function openComoJogar(aba){aba=aba||'regras';
 var peng2='<span class="como-pinguins">'+pinguinsHtml('aguia',2)+'</span>';
 /* v83: revisão aprovada — textos curtos pra quem nunca viu
    ou quer relembrar, sem narrar animação nem repetir entre
    abas; desenhos novos de contagem e pinguins+Sua vez */
 var regras=
  comoPassoHtml(peng2+comoLequeHtml([1,3,5,7]),
   'O objetivo',
   ['Livre-se de <strong>todas as suas cartas</strong>.',
    'Quem ficar por último com cartas <strong>perde um pinguim</strong>.',
    '<strong>2 a 6 jogadores:</strong> 8 cartas cada, o resto fica no baralho.'])+
  comoPassoHtml('<span class="como-mao-exemplo">'+
    comoCartaHtml(3)+comoCartaHtml(4,'sel sobe')+
    comoCartaHtml(4,'sel sobe')+comoCartaHtml(4,'sel sobe')+
    comoCartaHtml(1)+'</span>',
   'Mão fixa, bando junto',
   ['A ordem da mão <strong>nunca muda</strong>.',
    'Só jogam juntos números iguais <strong>adjacentes</strong> — os três 4 da figura.',
    'Pode jogar <strong>parte</strong> de um bando maior; os que sobram se juntam.'])+
  comoPassoHtml('<span class="como-forca">'+
    '<span class="como-grupo">'+comoCartaHtml(1)+comoCartaHtml(1)+
    comoCartaHtml(1)+comoCartaHtml(1)+'</span>'+
    '<span class="como-maior">&gt;</span>'+
    '<span class="como-grupo">'+comoCartaHtml(7)+comoCartaHtml(7)+
    comoCartaHtml(7)+'</span></span>',
   'O que é mais forte',
   ['Mesa vazia: <strong>qualquer bando</strong> abre — e não dá pra passar.',
    '<strong>Mais cartas</strong> vence: quatro 1 vencem três 7.',
    'Mesmo tanto: vence o <strong>número maior</strong>. Igual não supera.'])+
  comoPassoHtml('<span class="como-recolher-ex">'+
    comoCartaHtml(6,'atual-inclina')+
    '<span class="como-anterior-ex">'+comoCartaHtml(5)+'</span>'+
    comoSetaHtml('baixo')+'</span>',
   'Depois de superar',
   ['Recolha o bando anterior <strong>inteiro</strong> pra qualquer posição da sua mão, ou <strong>descarte</strong> ele.',
    'É escolhendo onde ele entra que se montam bandos novos.'])+
  comoPassoHtml('<span class="como-passar-ex">'+
    comoCartaHtml('verso','baralho-ex')+comoSetaHtml('direita')+
    comoCartaHtml(2,'flutua')+'</span>',
   'Passar é comprar',
   ['Não quer ou não consegue superar? <strong>Compre 1 carta</strong> do baralho e insira <strong>onde quiser</strong> na mão, ou descarte. Sem cartas no baralho, passa sem comprar.',
    'Se <strong>todos passarem</strong>, o bando da mesa é descartado e quem o jogou abre de novo.'])+
  comoPassoHtml(peng2,
   'Fim da rodada',
   ['Quem zera a mão sai da rodada; o <strong>último com cartas perde um pinguim</strong> e começa a próxima.',
    'Perdeu os <strong>dois pinguins</strong>? Perdeu o jogo — <strong>todos os outros vencem juntos</strong>. Com 2 pessoas, vence a outra.']);
 var mexer=
  comoPassoHtml('<span class="como-mao-exemplo desliza-ex">'+
    comoCartaHtml(3)+comoCartaHtml(4,'sel sobe')+
    comoCartaHtml(4,'sel sobe')+comoCartaHtml(4,'sel sobe')+
    comoCartaHtml(1)+'<span class="como-dedo"></span></span>',
   'Deslize o dedo nas cartas iguais',
   ['Deslizar sobre cartas iguais e juntas <strong>seleciona o bando</strong>, mesmo fora da sua vez.',
    'Elas sobem com <strong>borda vermelha</strong>; deslizar de volta encolhe.'])+
  comoPassoHtml('<span class="como-arrastar-ex">'+
    comoCartaHtml(4,'sel')+comoCartaHtml(4,'sel')+
    comoSetaHtml('cima')+'</span>',
   'Arraste todas pra cima',
   ['Arrastou o bando pra mesa e soltou: <strong>jogou, na hora</strong>. Sem botão de jogar.',
    'Se não superar, o bando volta e aparece o aviso.'])+
  comoPassoHtml('<span class="como-rotulo-ex">Dudu</span>'+
    '<span class="como-bando-ex">'+comoCartaHtml(6,'inclina-esq')+
    comoCartaHtml(6,'inclina-dir')+'</span>',
   'Bando na mesa',
   ['Acima do bando fica <strong>só o nome de quem jogou</strong>; o seu fica sem nome.',
    'Na sua vez, <strong>“Sua vez”</strong> aparece no topo e a <strong>borda da tela pisca</strong>.'])+
  comoPassoHtml('<span class="como-contagem-ex">'+
    '<span class="como-contagem-chip azul">'+
    '<svg class="cartas-simbolo" viewBox="0 0 24 18" aria-hidden="true">'+
    '<rect x="2" y="4" width="9" height="13" rx="2" transform="rotate(-14 6 17)"/>'+
    '<rect x="8" y="3" width="9" height="13" rx="2"/>'+
    '<rect x="14" y="4" width="9" height="13" rx="2" transform="rotate(14 18 17)"/></svg>'+
    '<strong>5</strong></span>'+
    '<span class="como-contagem-chip rosa">'+
    '<svg class="cartas-simbolo" viewBox="0 0 24 18" aria-hidden="true">'+
    '<rect x="2" y="4" width="9" height="13" rx="2" transform="rotate(-14 6 17)"/>'+
    '<rect x="8" y="3" width="9" height="13" rx="2"/>'+
    '<rect x="14" y="4" width="9" height="13" rx="2" transform="rotate(14 18 17)"/></svg>'+
    '<strong>3</strong></span></span>',
   'Quantas cartas os oponentes têm',
   ['No topo, as <strong>cartinhas na cor de cada oponente</strong> mostram quantas cartas ele tem. A sua não aparece.',
    'Toque nelas: aparece só o nome dele.'])+
  comoPassoHtml('<span class="como-recolher-ex">'+
    comoCartaHtml(6,'atual-inclina')+
    '<span class="como-anterior-ex">'+comoCartaHtml(5)+'</span>'+
    comoSetaHtml('baixo')+'</span>',
   'Recolher arrastando',
   ['O bando superado fica à direita do seu: <strong>arraste pra posição que quiser na mão</strong> — a marca dourada mostra onde entra.',
    'Pra descartar, arraste <strong>em direção ao descarte</strong>, em cima à direita.',
    'Vale <strong>na hora</strong> ao soltar. Se demorar pra decidir, a borda dele <strong>pisca pra lembrar</strong>.'])+
  comoPassoHtml('<span class="como-passar-ex">'+
    comoCartaHtml('verso','baralho-ex')+comoSetaHtml('direita')+
    comoCartaHtml(2,'flutua')+'</span>',
   'Comprar do baralho',
   ['Passar é <strong>tocar no baralho</strong>. A carta aparece <strong>acima da sua mão</strong>: arraste pra onde quiser guardar, ou pro descarte.'])+
  comoPassoHtml('<span class="como-descarte-ex">'+
    comoCartaHtml(2,'leque-carta')+comoCartaHtml(5,'leque-carta')+
    comoCartaHtml(7,'leque-carta')+comoCartaHtml(3,'leque-carta')+
    '</span>'+peng2,
   'Descarte e pinguins',
   ['Toque na pilha de descarte: as cartas <strong>abrem em leque</strong>. Toque de novo pra voltar.',
    'Seus pinguins ficam no topo, <strong>na cor do seu nome</strong>; o <strong>Placar</strong> mostra os de todo mundo.',
    'A próxima rodada <strong>começa sozinha</strong>, sem botão.'])+
  comoPassoHtml('<span class="como-menu-ex">'+arteHtml('como-arte-menu')+'</span>',
   'Menu e sala',
   ['Toque na <strong>arte do Nanatoridori</strong>, lá em cima: <strong>Como jogar</strong>, <strong>Ver o vídeo</strong>, a troca da <strong>sua cor</strong> e <strong>Sair da sala</strong>.',
    '<strong>Entrar numa sala</strong>: código de <strong>3 letras</strong> ou <strong>Ler QR Code</strong>.',
    'Minimizou ou bloqueou a tela? Volte: o jogo <strong>reconecta sozinho</strong> e continua a partida.']);
 openModal('<h2>Como jogar</h2><button class="btn-pequeno ver-video-como" data-action="ver-video">▶ Ver o vídeo</button><div class="abas">'+
  '<button class="'+(aba==='regras'?'ativa':'')+'" data-action="aba" data-aba="regras">Regras do jogo</button>'+
  '<button class="'+(aba==='mexer'?'ativa':'')+'" data-action="aba" data-aba="mexer">Como mexer na tela</button></div>'+
  '<div class="como-corpo">'+(aba==='regras'?regras:mexer)+'</div>'+
  '<button class="btn-grande criar" data-action="fechar-modal">Entendi</button>','como');}
function tocarCarta(i){var v=ui.view;if(!v||!v.you)return;
 var hand=v.you.hand,sel=ui.selecionadas;
 if(sel.indexOf(i)>=0){ /* encolhe a partir da ponta tocada */
  if(i===sel[0])sel.shift();else if(i===sel[sel.length-1])sel.pop();
  else sel=[i];
 }else if(!sel.length)sel=[i];
 else if(hand[i].value===hand[sel[0]].value&&
   (i===sel[0]-1||i===sel[sel.length-1]+1)){sel.push(i);sel.sort(function(a,b){return a-b;});}
 else sel=[i];
 ui.selecionadas=sel;
 render();}
/* Arrastar (v12, das prévias aprovadas): bando selecionado
   arrastado pra mesa = jogada; bando anterior inclinado
   arrastado pra posição na mão = recolher ali. Mão em leque
   também durante o arrastar (cada carta mantém seu ângulo). */
var arrasto=null,suprimirCliqueAte=0;
function minhaVezAgora(){var v=ui.view;
 return !!(v&&v.phase==='playing'&&v.currentId===ui.myId&&!v.pending);}
function indiceInsercaoMao(x){
 var cartas=document.querySelectorAll('.mao .carta[data-i]');
 for(var i=0;i<cartas.length;i++){var r=cartas[i].getBoundingClientRect();
  if(x<r.left+r.width/2)return i;}
 return cartas.length;}
function mostrarMarcaInsercao(x,y){
 var marca=document.getElementById('marca-insercao');
 var mao=document.querySelector('.mao'),area=document.querySelector('.mao-area');
 if(!marca||!mao||!area)return -1;
 var r=mao.getBoundingClientRect(),ra=area.getBoundingClientRect();
 var escM=escalaAtual();
 var dentro=y>r.top-52*escM&&y<r.bottom+34*escM&&x>r.left-24*escM&&x<r.right+24*escM;
 if(!dentro){marca.style.display='none';return -1;}
 var idx=indiceInsercaoMao(x);
 var cartas=document.querySelectorAll('.mao .carta[data-i]'),left;
 if(!cartas.length)left=ra.width/2;
 else if(idx>=cartas.length){var lr=cartas[cartas.length-1].getBoundingClientRect();
  left=lr.right-ra.left+4;}
 else{var cr=cartas[idx].getBoundingClientRect();left=cr.left-ra.left-4;}
 marca.style.left=left+'px';marca.style.display='block';
 return idx;}
function esconderMarcaInsercao(){
 var marca=document.getElementById('marca-insercao');
 if(marca)marca.style.display='none';}
function sobreDescarte(x,y,dx,dy){
 var desc=document.querySelector('[data-action="descarte"],.descarte-alvo');
 var rd=desc?desc.getBoundingClientRect():null;
 /* direção basta (v17): arrastar pra cima e pra direita, em
    direção ao descarte, já descarta — sem acertar a posição */
 var escS=escalaAtual();
 var dentro=!!(rd&&((x>rd.left-16*escS&&x<rd.right+16*escS&&
   y>rd.top-30*escS&&y<rd.bottom+16*escS)||direcaoDescarte(dx||0,dy||0)));
 if(desc)desc.classList.toggle('alvo',dentro);
 return dentro;}
/* Deslizar o dedo (v16): deslizar sobre cartas iguais e juntas
   seleciona o bando inteiro; depois arrastar todas pra cima usa.
   Seleção pintada sem redesenhar, pra não perder o toque. */
function cartaMaoSobX(x){
 var cartas=document.querySelectorAll('.mao .carta[data-i]'),melhor=-1,dist=1e9;
 for(var i=0;i<cartas.length;i++){var r=cartas[i].getBoundingClientRect();
  var d=Math.abs(x-(r.left+r.width/2));
  if(d<dist){dist=d;melhor=i;}}
 return melhor;}
function pintarSelecaoMao(){
 document.querySelectorAll('.mao .carta[data-i]').forEach(function(el){
  var i=+el.getAttribute('data-i'),sel=ui.selecionadas.indexOf(i)>=0;
  el.classList.toggle('sel',sel);
  el.style.zIndex=sel?30:i+1;});}
function selecionarDeslizando(ancora,alvo){
 var v=ui.view;if(!v||!v.you)return;
 var hand=v.you.hand;if(!hand[ancora]||!hand[alvo])return;
 var val=hand[ancora].value,passo=alvo>=ancora?1:-1,fim=ancora;
 while(fim!==alvo&&hand[fim+passo]&&hand[fim+passo].value===val)fim+=passo;
 var sel=[];for(var i=Math.min(ancora,fim);i<=Math.max(ancora,fim);i++)sel.push(i);
 ui.selecionadas=sel;pintarSelecaoMao();}
document.addEventListener('pointerdown',function(ev){
 var v=ui.view;if(!v)return;
 /* v73: no intervalo do salvou não seleciona nem arrasta carta;
    v80: no replay do teste também não */
 if((intervaloSalvaAtivo()||replayTesteAtivo())&&ev.target.closest&&
    ev.target.closest('[data-arrastar-anterior],[data-arrastar-comprada],.mao .carta[data-i]'))return;
 var ant=ev.target.closest?ev.target.closest('[data-arrastar-anterior]'):null;
 if(ant&&v.pending&&v.pending.kind==='collect'&&v.pending.playerId===ui.myId){
  ev.preventDefault();
  arrasto={tipo:'anterior',el:ant,x:ev.clientX,y:ev.clientY,idx:-1,noDescarte:false,moved:false};
  ant.classList.add('arrastando');
  try{ant.setPointerCapture(ev.pointerId);}catch(e){}
  return;}
 var comprada=ev.target.closest?ev.target.closest('[data-arrastar-comprada]'):null;
 if(comprada&&v.pending&&v.pending.kind!=='collect'&&v.pending.playerId===ui.myId){
  ev.preventDefault();
  arrasto={tipo:'comprada',el:comprada,x:ev.clientX,y:ev.clientY,idx:-1,noDescarte:false,moved:false};
  comprada.classList.add('arrastando');
  try{comprada.setPointerCapture(ev.pointerId);}catch(e){}
  return;}
 var carta=ev.target.closest?ev.target.closest('.mao .carta[data-i]'):null;
 if(!carta)return; /* deslizar seleciona mesmo fora da vez (v18) */
 var i=+carta.getAttribute('data-i');
 var jaSel=ui.selecionadas.indexOf(i)>=0;
 var sel=ui.selecionadas,selAntes=sel.slice(),hand=v.you?v.you.hand:[],ancora=i;
 if(jaSel&&sel.length)ancora=i===sel[0]?sel[sel.length-1]:sel[0];
 else if(sel.length&&hand[i]&&hand[sel[0]]&&
   hand[i].value===hand[sel[0]].value&&
   (i===sel[0]-1||i===sel[sel.length-1]+1)){
  ancora=i<sel[0]?sel[sel.length-1]:sel[0];
  ui.selecionadas=[];for(var k=Math.min(ancora,i);k<=Math.max(ancora,i);k++)
   ui.selecionadas.push(k);
  render();carta=document.querySelector('.mao .carta[data-i="'+i+'"]');
 }else{ui.selecionadas=[i];render();
  carta=document.querySelector('.mao .carta[data-i="'+i+'"]');}
 if(!carta)return;
 ev.preventDefault();
 arrasto={tipo:'bando',el:carta,i:i,jaSel:jaSel,ancora:ancora,
  bandoSelecionado:ui.selecionadas.length>0&&(jaSel||(selAntes.length>0&&hand[i]&&hand[selAntes[0]]&&hand[i].value===hand[selAntes[0]].value&&(i===selAntes[0]-1||i===selAntes[selAntes.length-1]+1))),
  podeJogar:minhaVezAgora(),
  levantou:false,x:ev.clientX,y:ev.clientY,xLev:ev.clientX,yLev:ev.clientY,moved:false};
 try{carta.setPointerCapture(ev.pointerId);}catch(e){}});
document.addEventListener('pointermove',function(ev){
 if(!arrasto)return;
 var dx=ev.clientX-arrasto.x,dy=ev.clientY-arrasto.y;
 if(Math.abs(dx)+Math.abs(dy)>8)arrasto.moved=true;
 if(!arrasto.moved)return;
 ev.preventDefault();
 if(arrasto.tipo==='anterior'){
  arrasto.el.style.transform='translate('+dx+'px,'+dy+'px) rotate(6deg)';
  arrasto.noDescarte=sobreDescarte(ev.clientX,ev.clientY,dx,dy);
  arrasto.idx=arrasto.noDescarte?-1:mostrarMarcaInsercao(ev.clientX,ev.clientY);
  if(arrasto.noDescarte)esconderMarcaInsercao();
 }else if(arrasto.tipo==='comprada'){
  arrasto.el.style.transform='translate('+dx+'px,'+dy+'px)';
  arrasto.noDescarte=sobreDescarte(ev.clientX,ev.clientY,dx,dy);
  arrasto.idx=arrasto.noDescarte?-1:mostrarMarcaInsercao(ev.clientX,ev.clientY);
  if(arrasto.noDescarte)esconderMarcaInsercao();
 }else{
  if(!arrasto.podeJogar){ /* fora da vez: só deslizar seleciona */
   var alvoFora=cartaMaoSobX(ev.clientX);
   if(alvoFora>=0)selecionarDeslizando(arrasto.ancora,alvoFora);
   return;}
  var mao=document.querySelector('.mao');
  var rm=mao?mao.getBoundingClientRect():null;
  /* v48: bando já selecionado arrasta inteiro, segurando em
     qualquer carta dele — sem deslizar encolher/trocar seleção */
  if(!arrasto.bandoSelecionado&&!arrasto.levantou&&dy>-56*escalaAtual()&&rm&&ev.clientY>rm.top-70*escalaAtual()){
   /* deslizando sobre a mão: seleciona as iguais adjacentes */
   var alvo=cartaMaoSobX(ev.clientX);
   if(alvo>=0)selecionarDeslizando(arrasto.ancora,alvo);
   return;}
  if(!arrasto.levantou){arrasto.levantou=true;
   if(!arrasto.bandoSelecionado){arrasto.xLev=ev.clientX;arrasto.yLev=ev.clientY;}}
  var dxL=ev.clientX-arrasto.xLev,dyL=ev.clientY-arrasto.yLev;
  document.querySelectorAll('.mao .carta.sel').forEach(function(el){
   el.classList.add('arrastando');
   el.style.transform='translate('+dxL+'px,'+(dyL-18*escalaAtual())+'px) '+
    'rotate(var(--rot,0deg))';});}});
document.addEventListener('pointerup',function(ev){
 if(!arrasto)return;
 var a=arrasto;arrasto=null;esconderMarcaInsercao();
 if(a.moved)suprimirCliqueAte=Date.now()+350;
 if(a.tipo==='comprada'){
  if(a.moved&&a.noDescarte){
   if(!doAction({type:'discardPending'}))render();}
  else if(a.moved&&a.idx>=0){
   if(!doAction({type:'insert',position:a.idx}))render();}
  else render();
  return;}
 if(a.tipo==='anterior'){
  if(a.moved&&a.noDescarte){
   if(!doAction({type:'discardPending'}))render();}
  else if(a.moved&&a.idx>=0){
   if(!doAction({type:'insert',position:a.idx}))render();}
  else{a.el.classList.remove('arrastando');
   a.el.style.transition='transform .25s';a.el.style.transform='';
   setTimeout(function(){if(a.el)a.el.style.transition='';},280);}
  return;}
 var dy=ev.clientY-a.y;
 var centro=document.querySelector('.centro-mesa');
 var r=centro?centro.getBoundingClientRect():null;
 var soltouNaMesa=a.podeJogar&&a.moved&&(dy<-70||
  (r&&ev.clientY>=r.top&&ev.clientY<=r.bottom));
 if(soltouNaMesa){
  if(podeJogar(ui.view)){
   var indices=ui.selecionadas.slice();
   ui.selecionadas=[];
   if(!doAction({type:'play',indices:indices})){
    ui.selecionadas=indices;render();}}
  else{toast('Esse bando não supera o da mesa.');render();}
 }else if(a.moved){render();}
 else if(a.jaSel){tocarCarta(a.i);}});
document.addEventListener('pointercancel',function(){
 if(!arrasto)return;
 arrasto=null;esconderMarcaInsercao();render();});
/* Tela fixa (v33, igual ao Pipoca v70): arrastar pra cima/baixo
   não move nem quica a página em nenhuma tela, inclusive sobre
   botões e campos; só rolam por dentro Como jogar, janelas e
   lista de quem já entrou, e só enquanto houver conteúdo naquela
   direção. Arrastar cartas usa pointer events, sem efeito. */
var toqueRolagemY=null;
function rolagemInternaPermitida(ev,deltaY){
 var el=ev.target&&ev.target.closest?ev.target.closest('.como-corpo,.modal-caixa,.jogadores,.tela.inicial,.placar-final,.lobby'):null;
 while(el){
  if(el.scrollHeight>el.clientHeight+1){
   if(deltaY>0)return el.scrollTop>0;
   if(deltaY<0)return el.scrollTop+el.clientHeight<el.scrollHeight-1;
   return false;}
  el=el.parentElement&&el.parentElement.closest?el.parentElement.closest('.como-corpo,.modal-caixa,.jogadores,.tela.inicial,.placar-final,.lobby'):null;}
 return false;}
document.addEventListener('touchstart',function(ev){
 toqueRolagemY=ev.touches&&ev.touches[0]?ev.touches[0].clientY:null;},{passive:true});
document.addEventListener('touchmove',function(ev){
 if(!ev.touches||!ev.touches[0]||toqueRolagemY==null)return;
 if(!rolagemInternaPermitida(ev,ev.touches[0].clientY-toqueRolagemY))ev.preventDefault();},{passive:false});
document.addEventListener('touchend',function(){toqueRolagemY=null;},{passive:true});
document.addEventListener('touchcancel',function(){toqueRolagemY=null;},{passive:true});
document.addEventListener('wheel',function(ev){
 if(!rolagemInternaPermitida(ev,-ev.deltaY))ev.preventDefault();},{passive:false});
document.addEventListener('gesturestart',function(ev){
 ev.preventDefault();},{passive:false});
/* v33: teclado aberto compacta a inicial (classe no body); só
   classe e variáveis CSS mudam, o campo focado não é trocado */
document.addEventListener('focusin',function(ev){
 if(ev.target&&ev.target.matches&&ev.target.matches('input,textarea')){
  document.body.classList.add('teclado-aberto');conferirOrientacao();}});
document.addEventListener('focusout',function(ev){
 if(ev.target&&ev.target.matches&&ev.target.matches('input,textarea')&&
  !(ev.relatedTarget&&ev.relatedTarget.matches&&
   ev.relatedTarget.matches('input,textarea'))){
  document.body.classList.remove('teclado-aberto');
  conferirOrientacao();}});
document.addEventListener('click',function(ev){
 if(Date.now()<suprimirCliqueAte)return;
 var el=ev.target.closest('[data-action]');if(!el)return;
 var a=el.getAttribute('data-action');
 if(intervaloSalvaAtivo()&&(a==='carta'||a==='comprar'||
    a==='descarte'||a==='quem-contagem'))return;
 /* v80: durante o replay do teste só trocar de tela (cancela o
    replay), abrir o menu pra sair e fechar janela; o resto
    espera as cenas terminarem */
 if(replayTesteAtivo()&&a!=='teste-proxima-tela'&&
    a!=='menu-logo'&&a!=='sair'&&a!=='fechar-modal')return;
 if(el.hasAttribute('data-exige-nome')&&
   !nomePreenchido(ui.nomeDigitado!=null?ui.nomeDigitado:myName())){
  avisarFaltaNome();return;}
 switch(a){
  case 'entrar-sala':abrirPopupEntrar();break;
  case 'entrar-com-codigo':if(codigoCompleto(ui.codigoDigitado))enterByCode(ui.codigoDigitado);else pulsarCodigo();break;
  case 'scanner-cancelar':break;
  case 'cancelar-busca-codigo':if(ui.buscaCodigo)ui.buscaCodigo.cancelada=true;cancelCodeLookup();abrirPopupEntrar();break;
  case 'cancelar-entrada':abrirPopupEntrar();break;
  case 'cancelar-popup-entrar':closeModal();break;
  case 'cancelar-entrada-servidor':case 'voltar-inicio':closeModal();sairDaSala();break;
  case 'escolher-sala-codigo':{var cand=ui.codigoCandidatos,sala=cand&&cand.salas[+el.getAttribute('data-id')];if(sala)acceptInvite(sala.invite,cand.code);break;}
  case 'escolher-cor':openColorPicker();break;
  case 'trocar-cor':{var corTroca=el.getAttribute('data-cor');
   if(doAction({type:'setColor',color:corTroca})){
    ui.corInicial=corTroca;ui.corInicialManual=true;
    try{localStorage.setItem('nanatoridori-cor',corTroca);}catch(e){}
    selecionarPersonagem(el,corTroca);}break;}
  case 'criar':saveName();criarSala();break;
  case 'abrir-entrar':abrirPopupEntrar();break;
  case 'entrar-codigo':saveName();enterByCode(ui.codigoDigitado);break;
  case 'ler-qr':saveName();openScanner(function(text){acceptInvite(text);},function(){abrirPopupEntrar();});break;
  case 'continuar':continuarSalva();break;
  case 'apagar-salva':confirmarAcao('Apagar partida salva?',
   'A partida guardada neste aparelho será apagada.','Apagar',
   'apagar-salva');break;
  case 'aceitar-convite':aceitarConviteTela();break;
  case 'cor-inicio':openColorPicker();break;
  case 'cor-inicial':case 'cor':{var cor=el.getAttribute('data-cor');
   if(ui.view){if(doAction({type:'setColor',color:cor})){
     ui.corInicial=cor;ui.corInicialManual=true;
     try{localStorage.setItem('nanatoridori-cor',cor);}catch(e){}
     selecionarPersonagem(el,cor);}}
   else{ui.corInicial=cor;ui.corInicialManual=true;
    try{localStorage.setItem('nanatoridori-cor',cor);}catch(e){}
    selecionarPersonagem(el,cor);
    var av=document.querySelector('.avatar-personagem');
    if(av){var tmp=document.createElement('div');tmp.innerHTML=avatarHtml(cor);
     av.replaceWith(tmp.firstChild);}
    var pin=document.querySelector('.nome-pinguins');
    if(pin)pin.innerHTML=pinguinsHtml(cor,2);}
   break;}
  case 'fechar-personagem':closeModal();
   pulsoPersonagem(document.querySelector('.avatar-personagem'));break;
  case 'comecar':doAction({type:'start'});break;
  case 'sair':confirmarAcao('Sair da sala?',
   ui.teste?'O teste termina e você volta à tela inicial.'
    :'Você sai desta sala. Os outros continuam jogando.',
   'Sair','sair');break;
  case 'confirmar-acao':{var pendente=ui.confirmacaoPendente;
   ui.confirmacaoPendente=null;ui.confirmacaoDoMenu=false;
   closeModal();
   if(pendente==='apagar-salva'){apagarPartidaSalva();
    limparSessaoEmPartida();render();}
   else if(pendente==='sair')sairDaSala();
   break;}
  case 'cancelar-confirmacao':{var doMenu=ui.confirmacaoDoMenu;
   ui.confirmacaoPendente=null;ui.confirmacaoDoMenu=false;
   closeModal();if(doMenu)openMenuLogo();break;}
  case 'novo-codigo':case 'atualizar-codigo':gerarNovoCodigo();break;
  case 'alternar-qr':ui.qrAberto=!ui.qrAberto;openInviteModal(true);break;
  case 'mostrar-qr':ui.qrAberto=true;openInviteModal(true);break;
  case 'convite':openInviteModal();break;
  case 'menu-logo':openMenuLogo();break;
  case 'cor-menu':{var corMenu=el.getAttribute('data-cor');
   if(doAction({type:'setColor',color:corMenu})){
    ui.corInicial=corMenu;ui.corInicialManual=true;
    try{localStorage.setItem('nanatoridori-cor',corMenu);}catch(e){}
    openMenuLogo();}break;}
  case 'como-jogar':openComoJogar();break;
  case 'ver-video':abrirVideo();break;
  case 'video-tentar-de-novo':abrirVideo(true);break;
  case 'aba':openComoJogar(el.getAttribute('data-aba'));break;
  case 'fechar-modal':closeModal();break;
  case 'placar':openPlacar();break;
  case 'quem-contagem':mostrarQuemContagem(el.getAttribute('data-id'));break;
  case 'descarte':openDescarte();break;
  case 'fechar-descarte':fecharDescarte();break;
  case 'carta':tocarCarta(+el.getAttribute('data-i'));break;
  case 'comprar':if(doAction({type:'pass'}))ui.selecionadas=[];break;
  case 'teste-qtd':lerNomesConfigTeste();
   if(ui.testeConfig){ui.testeConfig.quantidade=
    Math.max(2,Math.min(6,+el.getAttribute('data-qtd')||2));
    renderConfigTeste();}break;
  case 'teste-comecar':comecarTeste();break;
  case 'teste-cancelar-config':abrirPopupEntrar();break;
  case 'teste-proxima-tela':trocarProximaTelaTeste();break;
  case 'nova-partida':if(ui.teste)novaPartidaTeste();
   else doAction({type:'newMatch'});break;
 }});
$modal.addEventListener('click',function(ev){if(ev.target===$modal)closeModal();});
/* v36: celular, iPad e tablet só em retrato. Em paisagem o
   aviso cobre a tela e bloqueia o jogo até voltar a ficar em pé;
   o texto nomeia o aparelho (prévia aprovada). */
function conferirOrientacao(){
 var tipo=tipoAparelhoAtual();
 var nome=tipo==='ipad'?'iPad':tipo==='tablet'?'tablet':'celular';
 document.body.classList.toggle('aparelho-celular',tipo==='celular');
 document.body.classList.toggle('aparelho-ipad',tipo==='ipad');
 document.body.classList.toggle('aparelho-tablet',
  tipo==='ipad'||tipo==='tablet');
 document.body.classList.toggle('aparelho-portatil',!!tipo);
 var titulo=document.getElementById('vire-titulo');
 var texto=document.getElementById('vire-texto');
 if(titulo)titulo.textContent='Vire o '+nome+' de volta';
 if(texto)texto.textContent='Pra jogar, deixe o '+nome+' em pé';
 var focado=document.activeElement;
 var digitando=!!(focado&&focado.matches&&
  focado.matches('input,textarea'))||
  document.body.classList.contains('teclado-aberto');
 var tipoOrientacao=window.screen&&window.screen.orientation&&
  window.screen.orientation.type;
 document.body.classList.toggle('vire-aparelho',
  deveVirarAparelho(tipo,innerWidth,innerHeight,tipoOrientacao,
   digitando));}
addEventListener('resize',conferirOrientacao);
if(window.screen&&window.screen.orientation&&
   window.screen.orientation.addEventListener)
 window.screen.orientation.addEventListener('change',
  conferirOrientacao);
var timerResize=null;
function aoRedimensionar(){
 aplicarEscala(); /* v33: altura visível já, sem redesenhar */
 if(timerResize)clearTimeout(timerResize);
 timerResize=setTimeout(function(){
  conferirOrientacao();aplicarEscala();
  if(arrasto)return;
  /* v28: teclado abrindo/fechando dispara resize; redesenhar aqui
     substituía o campo focado e o teclado fechava na hora (bug
     do vídeo ao digitar o nome). Com nome/código focado, não
     redesenha; ao fechar o teclado o resize seguinte redesenha. */
  var focado=document.activeElement;
  if(focado&&(focado.id==='nome'||focado.id==='codigo'))return;
  render();
  if(ui.descarteAberto)openDescarte();},150);}
addEventListener('resize',aoRedimensionar);
if(typeof visualViewport!=='undefined'&&visualViewport.addEventListener){
 visualViewport.addEventListener('resize',aoRedimensionar);
 visualViewport.addEventListener('scroll',aplicarEscala);}
addEventListener('orientationchange',function(){
 setTimeout(conferirOrientacao,80);aoRedimensionar();});
/* convite por QR: #entrar=... */
(function(){var m=location.hash.match(/entrar=([0-9]+\.[A-Za-z0-9\-_]+)/);
 if(m){try{var inv=decodeInvite(m[1]);if(inv)ui.pendingInvite=inv;}
  catch(e){/* convite danificado: abre a inicial normal */}}})();
setInterval(function(){
 if(replayTesteAtivo()||!minhaVezAgora()||!ui.view.active)return;
 var b=document.getElementById('baralho-pilha');if(!b)return;
 b.classList.remove('pisca');void b.offsetWidth;b.classList.add('pisca');
 setTimeout(function(){b.classList.remove('pisca');},1450);},30000);
conferirOrientacao();aplicarEscala();render();verificarAtualizacao(true);
/* v75: recarregou/reabriu a mesma aba no meio da sala (sem convite
   novo mandando entrar em outra): retoma a partida salva sozinho
   e o connectRelay pede o snapshot oficial aos pares */
if(!ui.pendingInvite&&sessaoEmPartida()&&savedGame())continuarSalva();
})(typeof window!=='undefined'?window:globalThis);

/* v105: música de fundo + controle discreto (opção A) */
(function(){
 var ICONE_ON='<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#2b5340" stroke="#2b5340" stroke-linejoin="round"><path d="M13 29V8L30 4V24" fill="none" stroke-width="3.2"/><ellipse cx="8" cy="30" rx="5" ry="3.6"/><ellipse cx="25" cy="25" rx="5" ry="3.6"/></g></svg>';
 var ICONE_OFF='<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#6f7a69" stroke="#6f7a69" stroke-linejoin="round"><path d="M13 29V8L30 4V24" fill="none" stroke-width="3.2"/><ellipse cx="8" cy="30" rx="5" ry="3.6"/><ellipse cx="25" cy="25" rx="5" ry="3.6"/></g><path d="M5 4L36 37" stroke="#e0e9c1" stroke-width="6" stroke-linecap="round"/><path d="M5 4L36 37" stroke="#755e50" stroke-width="2.7" stroke-linecap="round"/></svg>';
 if(typeof document==='undefined')return;
 var ligada=true;
 try{ligada=localStorage.getItem('nanatoridori-musica')!=='0';}catch(e){}
 var audio=null,btn=null;
 function garantirAudio(){
  if(audio)return audio;
  audio=new Audio(window.NANATORIDORI_MUSICA);
  audio.loop=true;audio.volume=.22;audio.preload='auto';
  return audio;}
 function pintar(){
  if(!btn)return;
  btn.innerHTML=(ligada?ICONE_ON:ICONE_OFF)+
   '<span class="musica-ondas" aria-hidden="true"><i></i><i></i><i></i></span>';
  btn.setAttribute('aria-pressed',ligada?'true':'false');
  btn.setAttribute('aria-label',ligada?'Desligar música':'Ligar música');
  btn.classList.toggle('desligada',!ligada);}
 function ondas(saindo){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var caixa=btn.querySelector('.musica-ondas');if(!caixa)return;
  caixa.classList.remove('saindo','voltando');void caixa.offsetWidth;
  caixa.classList.add(saindo?'saindo':'voltando');
  setTimeout(function(){caixa.classList.remove('saindo','voltando');},760);}
 function tocar(){garantirAudio().play().catch(function(){});}
 function alternar(){
  ligada=!ligada;
  localStorage.setItem('nanatoridori-musica',ligada?'1':'0');
  pintar();ondas(ligada);
  if(ligada)tocar();else if(audio)audio.pause();}
 /* v107: sem música (e sem botão) na tela de jogo, nas cenas de
    ganhou/perdeu e no vídeo; nos demais ambientes ela toca.
    Ao sair, retoma só se estava tocando antes. */
 var bloqueado=false,tocavaAntes=false;
 function ambienteBloqueado(){
  return !!document.querySelector('video.video-jogador-video')||
   !!document.querySelector('.tela.mesa')||
   !!document.querySelector('#perda-pinguim.rodando,'+
    '#salva-pinguim.rodando,#perde-dois.rodando');}
 function posicionar(){
  if(!btn)return;
  var agora=ambienteBloqueado();
  if(agora&&!bloqueado){
   tocavaAntes=ligada&&!!audio&&!audio.paused;
   if(audio)audio.pause();}
  if(!agora&&bloqueado&&tocavaAntes&&ligada)tocar();
  bloqueado=agora;
  btn.classList.toggle('em-video',agora);
  btn.classList.toggle('em-partida',!!document.querySelector('.tela.mesa'));
  btn.classList.toggle('em-lobby',!!document.querySelector('.lobby-tela'));
  var modal=document.getElementById('modal');
  btn.classList.toggle('em-modal',!!(modal&&modal.classList.contains('aberto')));}
 function montar(){
  if(btn||!document.body)return;
  btn=document.createElement('button');
  btn.type='button';btn.className='musica-botao';
  btn.addEventListener('click',alternar);
  document.body.appendChild(btn);pintar();posicionar();
  new MutationObserver(posicionar).observe(document.getElementById('app'),
   {childList:true});
  var modalEl=document.getElementById('modal');
  if(modalEl)new MutationObserver(posicionar).observe(modalEl,
   {childList:true,attributes:true,attributeFilter:['class']});
  new MutationObserver(function(muts){
   for(var i=0;i<muts.length;i++){
    var id=muts[i].target&&muts[i].target.id;
    if(muts[i].type==='childList'||id==='perda-pinguim'||
     id==='salva-pinguim'||id==='perde-dois'){
     posicionar();return;}}}).observe(document.body,
   {childList:true,attributes:true,attributeFilter:['class'],
    subtree:true});
  var retrato=innerHeight>=innerWidth;
  addEventListener('resize',function(){
   var agora=innerHeight>=innerWidth;
   if(agora!==retrato){retrato=agora;
    var v=document.querySelector('video.video-jogador-video');
    if(v&&!v.paused)v.pause();}
   posicionar();});
  if(ligada){
   var gesto=function(){if(bloqueado)return;
    if(ligada&&audio&&audio.paused)tocar();
    else if(ligada&&!audio)tocar();};
   document.addEventListener('pointerdown',gesto,{once:true});
   tocar();}
  document.addEventListener('visibilitychange',function(){
   if(!audio)return;
   if(document.hidden)audio.pause();
   else if(ligada&&!bloqueado)tocar();});}
 if(document.readyState==='loading')
  document.addEventListener('DOMContentLoaded',montar);
 else montar();
})();
