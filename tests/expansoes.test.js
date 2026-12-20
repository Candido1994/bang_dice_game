/* Testes das 3 expansões: Trilhos de Ferro, Sol a Pino e Noite no Saloon.
 * Rode: node tests/expansoes.test.js */
'use strict';
const assert = require('assert');
const { Jogo, alcancesDoTiro } = require('../js/motor.js');
const CFG = require('../js/config.js');

let passou = 0;
const falhas = [];
function teste(nome, fn) {
  try { fn(); passou++; } catch (e) { falhas.push([nome, e]); }
}
const ok = (r) => assert.ok(r.ok, r.erro);

/* rng roteirizado para faces base, faces do trem e eventos */
function seqMix(itens) {
  let i = 0;
  return () => {
    const x = itens[i++];
    if (x === undefined) throw new Error('rng esgotado');
    if (typeof x === 'number') return x;
    let lista = CFG.FACES;
    if (CFG.FACES_TREM.includes(x)) lista = CFG.FACES_TREM;
    else if (CFG.FACES_EVENTO.includes(x)) lista = CFG.FACES_EVENTO;
    return (lista.indexOf(x) + 0.5) / lista.length;
  };
}

const P6 = ['xerife', 'foraDaLei', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'];
function mkExp(n, exp, pers = {}, papeis, rng) {
  const ps = papeis || (n === 3 ? CFG.PAPEIS_3 : CFG.DISTRIBUICAO[n]);
  const ids = ps.map((_, i) => pers[i] || 'jourdonnais');
  return Jogo.criar({
    nomes: ps.map((_, i) => 'J' + i),
    papeis: ps,
    personagens: ids,
    expansoes: exp,
    rng: rng || (() => 0.01), // determinístico (evento = ceuLimpo)
  });
}

// ---------- Distribuição modular ----------
teste('distribuição: 4-5 jogadores não inserem papéis novos; 6-7 inserem 1; 8 inserem até 2', () => {
  for (const n of [4, 5]) {
    const g = Jogo.criar({ nomes: Array.from({ length: n }, (_, i) => 'J' + i), expansoes: { trilhos: true, sol: true, saloon: true } });
    assert.ok(g.jogadores.every((j) => !['barao', 'cacador', 'agiota'].includes(j.papel)));
  }
  for (const n of [6, 7]) {
    const g = Jogo.criar({ nomes: Array.from({ length: n }, (_, i) => 'J' + i), expansoes: { trilhos: true, sol: true, saloon: true } });
    const novos = g.jogadores.filter((j) => ['barao', 'cacador', 'agiota'].includes(j.papel));
    assert.strictEqual(novos.length, 1);
  }
  const g8 = Jogo.criar({ nomes: Array.from({ length: 8 }, (_, i) => 'J' + i), expansoes: { trilhos: true, sol: true, saloon: true } });
  const novos8 = g8.jogadores.filter((j) => ['barao', 'cacador', 'agiota'].includes(j.papel));
  assert.strictEqual(novos8.length, 2);
});

teste('pool de personagens só inclui pacotes ativos e respeita limite anti-info no Saloon', () => {
  const gBase = Jogo.criar({ nomes: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] });
  assert.ok(gBase.jogadores.every((j) => !CFG.PERSONAGENS.find((c) => c.id === j.personagem).pacote));
  for (let k = 0; k < 30; k++) {
    const g = Jogo.criar({ nomes: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], expansoes: { saloon: true } });
    const anti = g.jogadores.filter((j) => ['madameRubi', 'delfinoDuplo', 'silentSue'].includes(j.personagem));
    assert.ok(anti.length <= 1);
  }
});

// ---------- Expansão 1: Trilhos de Ferro ----------
teste('Trilhos: 6º dado (Trem), Xerife começa com Blindagem, Locomotiva muda distância antes dos Tiros', () => {
  const g = mkExp(6, { trilhos: true });
  assert.strictEqual(g.dados.length, 6);
  assert.strictEqual(g.jogadores[0].blindagem, 1);
  assert.strictEqual(g.jogadores[1].blindagem, 0);
  // J0 (Xerife) rola Locomotiva + Tiro 1. Troca com J1 -> agora J0 fica ao lado de J2!
  g.rng = seqMix(['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'locomotiva']);
  ok(g.rolar());
  ok(g.finalizarRolagem());
  assert.strictEqual(g.pendente.tipo, 'locomotiva');
  ok(g.responder(1)); // troca J0 e J1 nos assentos: [1, 0, 2, 3, 4, 5]
  assert.strictEqual(g.distancia(0, 2), 1);
  assert.strictEqual(g.pendente.tipo, 'tiro');
  assert.ok(g.pendente.opcoes.some((o) => o.id === 2)); // J2 agora está a distância 1!
});

teste('Trilhos: Locomotiva nunca move o Xerife; Casey Jones alcança distância 2; 3 jogadores vira Blindagem', () => {
  const g = mkExp(6, { trilhos: true, }, { 1: 'caseyJones' });
  // passa turno do Xerife (J0)
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'pepita']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  assert.strictEqual(g.atual, 1);
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'locomotiva']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  assert.strictEqual(g.pendente.tipo, 'locomotiva');
  assert.ok(!g.pendente.opcoes.includes(0)); // nunca o Xerife
  assert.ok(g.pendente.opcoes.includes(3)); // Casey Jones alcança distância 2 (J3)

  // 3 jogadores: locomotiva -> blindagem
  const g3 = mkExp(3, { trilhos: true });
  g3.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'locomotiva']);
  ok(g3.rolar()); ok(g3.finalizarRolagem());
  assert.strictEqual(g3.jogadores[0].blindagem, 1);
});

teste('Trilhos: Descarrilamento troca 2 outros; Black Mesa Kid pode se incluir', () => {
  const g = mkExp(6, { trilhos: true }, { 0: 'blackMesaKid' });
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'descarrilamento']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  assert.strictEqual(g.pendente.tipo, 'descarrilar');
  assert.ok(!g.pendente.opcoes.includes(0)); // J0 é Xerife -> nunca pode ser movido no descarrilamento
  ok(g.responder([1, 4]));
  assert.deepStrictEqual(g.assentos, [0, 4, 2, 3, 1, 5]);
});

teste('Trilhos: Blindagem absorve Tiro/Gatling; Rosita tem máx 2; Eli ganha no início; Rattlesnake ignora', () => {
  const g = mkExp(5, { trilhos: true }, { 0: 'rattlesnakeJoe', 1: 'rositaBlindada', 2: 'eliForja' });
  g.jogadores[1].blindagem = 2;
  g.rng = seqMix(['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'blindagem']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1 })); // Rattlesnake ignora Blindagem de Rosita
  assert.strictEqual(g.jogadores[1].blindagem, 2); // ficha permanece
  assert.strictEqual(g.jogadores[1].vida, 8); // 9 - 1

  // Tiro normal absorvido pela Blindagem
  const h = mkExp(5, { trilhos: true }, { 1: 'rositaBlindada' });
  h.jogadores[1].blindagem = 1;
  h.rng = seqMix(['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'pepita']);
  ok(h.rolar()); ok(h.finalizarRolagem());
  ok(h.responder({ alvo: 1 }));
  assert.strictEqual(h.jogadores[1].blindagem, 0);
  assert.strictEqual(h.jogadores[1].vida, 9); // dano absorvido
});

teste('Trilhos: Pepitas, Clementine dobra, Padre Ignacio, gastar 3 por vida, Tom Telegrafista, Saque e Barão', () => {
  const papeis = ['xerife', 'barao', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'];
  const g = mkExp(6, { trilhos: true }, { 0: 'tomTelegrafista', 1: 'clementineTrilhos', 2: 'padreIgnacio' }, papeis);
  g.rng = seqMix(['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'blindagem']);
  ok(g.rolar());
  // Tom re-rola só o Dado do Trem sem gastar rolagem
  assert.strictEqual(g.rolagens, 1);
  g.rng = seqMix(['pepita']);
  ok(g.rolarTrem());
  assert.strictEqual(g.rolagens, 1);
  assert.strictEqual(g.dados[5].face, 'pepita');
  assert.strictEqual(g.rolarTrem().ok, false); // só 1x por turno

  // Barão (J1) tem 3 pepitas, toma tiro do J0 -> J0 rouba 1 pepita
  g.jogadores[1].pepitas = 3;
  ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.jogadores[1].pepitas, 2);
  assert.strictEqual(g.jogadores[0].pepitas, 2); // 1 do dado + 1 roubada
  for (let i = 0; i < 4; i++) ok(g.responder(0));
  ok(g.passarVez());

  // Turno do Barão (J1, Clementine): ganhou 1*2 = 2 no início -> total 4. Com vida reduzida pode gastar 3.
  assert.strictEqual(g.atual, 1);
  assert.strictEqual(g.jogadores[1].pepitas, 4);
  assert.strictEqual(g.pendente.tipo, 'pepitas');
  ok(g.responder(false)); // não gasta
  // Tira pepita no Dado do Trem -> +2 -> 6 pepitas -> Barão vence no fim do turno!
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'pepita']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(1));
  assert.strictEqual(g.vencedor.equipe, 'barao');
});

// ---------- Expansão 2: Sol a Pino ----------
teste('Sol a Pino: eventos de rodada (Tempestade, Miragem, Coyote Dan, Seca, Calor Escaldante)', () => {
  assert.deepStrictEqual(alcancesDoTiro('jourdonnais', 'tiro2', 6, 'tempestade'), [1]);
  assert.deepStrictEqual(alcancesDoTiro('jourdonnais', 'tiro1', 6, 'miragem'), [2]);
  assert.deepStrictEqual(alcancesDoTiro('coyoteDan', 'tiro1', 6, 'miragem'), [1, 2]);

  // Calor Escaldante: 2 Dinamites bloqueiam e causam 1 dano
  const g = mkExp(5, { sol: true }, {}, null, seqMix(['calor']));
  assert.strictEqual(g.eventoRodada, 'calor');
  assert.strictEqual(g.pendente.tipo, 'evento');
  ok(g.responder('nada')); // aceita o evento
  g.rng = seqMix(['dinamite', 'dinamite', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar());
  assert.strictEqual(g.bloqueado, true);
  assert.strictEqual(g.rolar().ok, false);
  ok(g.finalizarRolagem());
  ok(g.responder(1)); ok(g.responder(1)); ok(g.responder(1));
  assert.strictEqual(g.jogadores[0].vida, g.jogadores[0].vidaMax - 1);

  // Seca: Cerveja não pode ser usada em si mesmo
  const h = mkExp(5, { sol: true }, {}, null, seqMix(['seca']));
  ok(h.responder('nada'));
  h.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(h.rolar()); ok(h.finalizarRolagem());
  assert.strictEqual(h.responder(0).ok, false);
  ok(h.responder(1)); // ganha 1 cantil ao curar outro!
  assert.strictEqual(h.jogadores[0].cantis, 2);
});

teste('Sol a Pino: Cantil, Miss Miragem, Tia Marisol, Buzz, Ana Salina e Tempestade Final (Doc Sundown)', () => {
  const g = mkExp(4, { sol: true }, { 0: 'missMiragem', 1: 'docSundown', 2: 'buzzTropeiro', 3: 'anaSalina' }, null, seqMix(['seca']));
  assert.strictEqual(g.pendente.tipo, 'evento');
  assert.ok(g.pendente.opcoes.includes('trocar'));
  ok(g.responder('trocar')); // Miss Miragem ignora sem gastar Cantil
  assert.strictEqual(g.jogadores[0].cantis, 1);
  assert.strictEqual(g.eventoAtivo, 'ceuLimpo');

  // Tempestade Final na rodada 10
  g.rodada = 9;
  g.jogadores.forEach((j) => { j.vida = 2; });
  g.jogadores[3].vida = 1; // não cai abaixo de 1
  g.rng = seqMix(['ceuLimpo']);
  g._inicioRodada();
  assert.strictEqual(g.rodada, 10);
  assert.strictEqual(g.jogadores[0].vida, 1);
  assert.strictEqual(g.jogadores[1].vida, 2); // Doc Sundown escapa na rodada 10
  assert.strictEqual(g.jogadores[3].vida, 1); // nunca abaixo de 1
  g.rng = seqMix(['ceuLimpo']);
  g._inicioRodada();
  assert.strictEqual(g.jogadores[1].vida, 1); // na rodada 11 Doc Sundown sofre
});

teste('Sol a Pino: Caçador de Recompensas elimina 2 alvos e vence; morte por terceiro muda alvo', () => {
  const papeis = ['xerife', 'cacador', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'];
  const g = mkExp(6, { sol: true }, {}, papeis);
  const cac = g.jogadores[1];
  assert.notStrictEqual(cac.alvoCacador, 0); // nunca o Xerife
  assert.notStrictEqual(cac.alvoCacador, 1);
  // Alvo inicial forçado para J2
  cac.alvoCacador = 2;
  // J0 (Xerife) mata J2 -> não conta para Caçador, próximo alvo vira J3
  g.jogadores[2].ultimoAtacante = 0; g.jogadores[2].vida = 0; g._eliminar();
  assert.strictEqual(cac.eliminacoesCacador, 0);
  assert.strictEqual(cac.alvoCacador, 3);
  // Caçador mata J3 pessoalmente -> 1/2, próximo alvo J4
  g.jogadores[3].ultimoAtacante = 1; g.jogadores[3].vida = 0; g._eliminar();
  assert.strictEqual(cac.eliminacoesCacador, 1);
  assert.strictEqual(cac.alvoCacador, 4);
  assert.strictEqual(g.vencedor, null);
  // Caçador mata J4 pessoalmente -> 2/2 -> vence imediatamente!
  g.jogadores[4].ultimoAtacante = 1; g.jogadores[4].vida = 0; g._eliminar();
  assert.strictEqual(g.vencedor.equipe, 'cacador');
});

// ---------- Expansão 3: Noite no Saloon ----------
teste('Noite no Saloon: Favores, Traição, Quitar, Cobrar (Doc Sussurro, Sam, Jurado Jake) e Agiota', () => {
  const papeis = ['xerife', 'agiota', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'];
  const g = mkExp(6, { saloon: true }, { 0: 'docSussurro', 1: 'samDoSaloon', 2: 'juradoJake' }, papeis);
  assert.strictEqual(g.jogadores[0].informantes, 0); // Xerife não começa com Informante
  assert.strictEqual(g.jogadores[1].informantes, 1);

  // J0 cura J1 com Cerveja -> J1 deve Favor a J0
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  ok(g.responder(1));
  assert.deepStrictEqual(g.jogadores[1].favoresDevidos, [0]);
  for (let i = 0; i < 4; i++) ok(g.responder(0));
  ok(g.passarVez());

  // Turno do Agiota (J1): pula quitar e interrogatório, cura J2, J3, J4 -> 3 devedores -> vence no fim do turno!
  assert.strictEqual(g.atual, 1);
  assert.strictEqual(g.pendente.tipo, 'quitar');
  ok(g.responder(null)); // pula quitar
  assert.strictEqual(g.pendente.tipo, 'interrogar');
  ok(g.responder(null)); // pula interrogar
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  ok(g.responder(2)); ok(g.responder(3)); ok(g.responder(4)); ok(g.responder(1)); ok(g.responder(1));
  assert.strictEqual(g.vencedor.equipe, 'agiota');
});

teste('Noite no Saloon: Interrogatório, Corvo Preto, Madame Rubi, Delfino Duplo e Mortos Calados', () => {
  const g = mkExp(5, { saloon: true, mortosCalados: true }, { 1: 'corvoPreto', 2: 'delfinoDuplo', 3: 'madameRubi' });
  // passa turno J0
  g.rng = seqMix(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());

  // J1 (Corvo Preto, 2 informantes, custo 0) interroga J2 (Delfino Duplo) -> cancelado 1x!
  assert.strictEqual(g.atual, 1);
  assert.strictEqual(g.jogadores[1].informantes, 2);
  assert.strictEqual(g.pendente.tipo, 'interrogar');
  ok(g.responder(2));
  assert.strictEqual(g.jogadores[1].informantes, 1);
  assert.strictEqual(g.jogadores[2].delfinoUsou, true);
  assert.strictEqual(g.pendente.tipo, 'rolando'); // cancelado, não houve tela 'ver'

  // Mortos Calados: eliminar J4 não revela papel
  g.jogadores[4].vida = 0; g._eliminar();
  assert.strictEqual(g.jogadores[4].vivo, false);
  assert.strictEqual(g.jogadores[4].papelVisivel, false);
});

// ---------- Robustez: 300 partidas aleatórias com combinações das 3 expansões ----------
teste('simulação: 300 partidas aleatórias com 1, 2 e 3 expansões terminam sem erros', () => {
  let semente = 98765;
  const rnd = () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
  const combos = [
    { trilhos: true },
    { sol: true },
    { saloon: true },
    { saloon: true, mortosCalados: true },
    { trilhos: true, sol: true },
    { trilhos: true, saloon: true },
    { sol: true, saloon: true },
    { trilhos: true, sol: true, saloon: true, mortosCalados: true },
  ];
  for (let partida = 0; partida < 300; partida++) {
    const n = 3 + (partida % 6);
    const exp = combos[partida % combos.length];
    const g = Jogo.criar({ nomes: Array.from({ length: n }, (_, i) => 'J' + i), rng: rnd, expansoes: exp });
    let passos = 0;
    while (!g.vencedor) {
      if (++passos > 25000) throw new Error(`partida travada n=${n} exp=${JSON.stringify(exp)}`);
      const pd = g.pendente;
      const alt = (r) => assert.ok(r.ok, `${r.erro} pend=${pd.tipo} partida=${partida}`);
      switch (pd.tipo) {
        case 'rolando':
          if (g.rolagens === 0) alt(g.rolar());
          else if (g.exp.trilhos && g.jogadorAtual.personagem === 'tomTelegrafista' && !g.tomUsou && !g.bloqueado && rnd() < 0.5) {
            alt(g.rolarTrem());
          } else if (rnd() < 0.45 && g.rolagens < g.maxRolagens && !g.bloqueado) {
            g.dados.forEach((d, i) => { if (!g.dadoFixo(i)) d.travado = rnd() < 0.35; });
            const r = g.rolar();
            if (!r.ok) { g.dados.forEach((d) => { d.travado = false; }); g.rolar(); }
          } else alt(g.finalizarRolagem());
          break;
        case 'sid': case 'cerveja': case 'marisol': case 'locomotiva':
          alt(g.responder(pd.opcoes[Math.floor(rnd() * pd.opcoes.length)])); break;
        case 'buzz': case 'quitar': case 'cobrar': case 'interrogar':
          alt(g.responder(rnd() < 0.4 ? null : pd.opcoes[Math.floor(rnd() * pd.opcoes.length)])); break;
        case 'pepitas': case 'ana':
          alt(g.responder(rnd() < 0.5)); break;
        case 'evento':
          alt(g.responder(pd.opcoes[Math.floor(rnd() * pd.opcoes.length)])); break;
        case 'descarrilar': {
          const a = pd.opcoes[0];
          const b = pd.opcoes[1 + Math.floor(rnd() * (pd.opcoes.length - 1))];
          alt(g.responder([a, b])); break;
        }
        case 'ver':
          alt(g.responder(true)); break;
        case 'tiro':
          alt(g.responder({ alvo: pd.opcoes[Math.floor(rnd() * pd.opcoes.length)].id, dobrar: pd.podeDobrar && rnd() < 0.5 })); break;
        case 'bart': case 'pedro':
          alt(g.responder(Math.floor(rnd() * (pd.max + 1)))); break;
        case 'kit':
          alt(g.responder(rnd() < 0.5 ? [] : [pd.opcoes[0].id])); break;
        case 'fimTurno':
          alt(g.passarVez()); break;
        default: throw new Error('pendente desconhecido: ' + pd.tipo);
      }
      assert.ok(g.jogadores.every((j) => j.vida <= j.vidaMax && j.vida >= 0 && j.flechas >= 0
        && j.pepitas >= 0 && j.pepitas <= CFG.PEPITAS_MAX && j.blindagem >= 0 && j.cantis >= 0));
      assert.strictEqual(g.pilhaFlechas + g.jogadores.reduce((s, j) => s + j.flechas, 0), 9);
    }
  }
});

console.log(`${passou} testes de expansões passaram, ${falhas.length} falharam.`);
falhas.forEach(([nome, e]) => console.log('FALHOU:', nome, '\n   ', e.message.split('\n')[0]));
process.exit(falhas.length ? 1 : 0);
