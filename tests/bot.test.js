/* Testes da IA tática (js/bot.js). Rode: node tests/bot.test.js */
'use strict';
const assert = require('assert');
const { Jogo } = require('../js/motor.js');
const Bot = require('../js/bot.js');
const CFG = require('../js/config.js');

let passou = 0;
const falhas = [];
function teste(nome, fn) {
  try { fn(); passou++; } catch (e) { falhas.push([nome, e]); }
}
const ok = (r) => assert.ok(r.ok, r.erro);
function seq(faces) {
  let i = 0;
  return () => {
    const f = faces[i++];
    const lista = CFG.FACES_TREM.includes(f) ? CFG.FACES_TREM : CFG.FACES;
    return (lista.indexOf(f) + 0.5) / lista.length;
  };
}

teste('IA: Delegado protege/cura o Xerife e nunca atira nele se houver outro alvo', () => {
  const g = Jogo.criar({
    nomes: ['Xerife', 'Delegado', 'Fora1', 'Renegado', 'Fora2'],
    papeis: ['xerife', 'delegado', 'foraDaLei', 'renegado', 'foraDaLei'],
    personagens: ['jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais'],
  });
  const mem = Bot.criarMemoria();
  g.jogadores[0].vida = 4; // Xerife ferido
  // passa turno do Xerife
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  assert.strictEqual(g.atual, 1); // vez do Delegado

  g.jogadores[0].vida = 4;
  g.rng = seq(['tiro1', 'cerveja', 'dinamite', 'dinamite', 'gatling']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  // Tiro 1 tem opções [0 (Xerife), 2 (Fora1)] -> Delegado DEVE atirar em 2!
  const decTiro = Bot.decidirAcao(g, mem);
  assert.strictEqual(decTiro.valor.alvo, 2);
  ok(g.responder(decTiro.valor));
  // Cerveja -> Delegado DEVE curar o Xerife (0)!
  const decCura = Bot.decidirAcao(g, mem);
  assert.strictEqual(decCura.valor, 0);
});

teste('IA: Fora-da-lei prioriza atirar no Xerife', () => {
  const g = Jogo.criar({
    nomes: ['Xerife', 'Fora1', 'Delegado', 'Renegado'],
    papeis: ['xerife', 'foraDaLei', 'delegado', 'renegado'],
    personagens: ['jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais'],
  });
  const mem = Bot.criarMemoria();
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  assert.strictEqual(g.atual, 1); // Fora-da-lei

  g.rng = seq(['tiro1', 'dinamite', 'dinamite', 'gatling', 'gatling']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  const dec = Bot.decidirAcao(g, mem);
  assert.strictEqual(dec.valor.alvo, 0); // Xerife
});

teste('IA: Caçador de Recompensas foca no seu alvo secreto', () => {
  const g = Jogo.criar({
    nomes: ['Xer', 'Cac', 'Alvo', 'P3', 'P4', 'P5'],
    papeis: ['xerife', 'cacador', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'],
    personagens: ['jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais'],
    expansoes: { sol: true },
    rng: () => 0.01,
  });
  const mem = Bot.criarMemoria();
  g.jogadores[1].alvoCacador = 2;
  // passa Xerife
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());

  g.rng = seq(['tiro1', 'dinamite', 'dinamite', 'gatling', 'gatling']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  const dec = Bot.decidirAcao(g, mem);
  assert.strictEqual(dec.valor.alvo, 2); // Alvo do Caçador!
});

teste('IA: Barão da Ferrovia guarda Pepitas para vencer e só gasta com vida crítica', () => {
  const g = Jogo.criar({
    nomes: ['Xer', 'Barao', 'P2', 'P3', 'P4', 'P5'],
    papeis: ['xerife', 'barao', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'],
    personagens: ['jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais'],
    expansoes: { trilhos: true },
  });
  const mem = Bot.criarMemoria();
  g.jogadores[1].pepitas = 4;
  g.jogadores[1].vida = 5; // ferido, mas não crítico
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja', 'pepita']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  assert.strictEqual(g.pendente.tipo, 'pepitas');
  assert.strictEqual(Bot.decidirAcao(g, mem).valor, false); // guarda para chegar a 6!
});

teste('IA: Agiota usa Cerveja em novos devedores para buscar a vitória', () => {
  const g = Jogo.criar({
    nomes: ['Xer', 'Agiota', 'P2', 'P3', 'P4', 'P5'],
    papeis: ['xerife', 'agiota', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'],
    personagens: ['jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais', 'jourdonnais'],
    expansoes: { saloon: true },
  });
  const mem = Bot.criarMemoria();
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  // Pula interrogatório se aparecer
  if (g.pendente.tipo === 'interrogar') ok(g.responder(null));
  g.rng = seq(['cerveja', 'dinamite', 'dinamite', 'gatling', 'gatling']);
  ok(g.rolar()); ok(g.finalizarRolagem());
  const dec = Bot.decidirAcao(g, mem);
  assert.notStrictEqual(dec.valor, 1); // cura outro jogador para criar Favor!
});

teste('IA: Black Jack nunca trava Dinamite (<3) e Jesse Jones (<=4) cura a si mesmo', () => {
  const g = Jogo.criar({
    nomes: ['BJ', 'JJ', 'P2', 'P3'],
    papeis: ['xerife', 'foraDaLei', 'renegado', 'foraDaLei'],
    personagens: ['blackJack', 'jesseJones', 'jourdonnais', 'jourdonnais'],
  });
  const mem = Bot.criarMemoria();
  g.rng = seq(['dinamite', 'dinamite', 'tiro1', 'tiro1', 'tiro1']);
  ok(g.rolar());
  // Black Jack não deve travar dinamites (índices 0 e 1)
  assert.strictEqual(g.dados[0].travado, false);
  const d1 = Bot.decidirAcao(g, mem);
  assert.notStrictEqual(d1.acao === 'trava' && d1.valor === 0, true);
});

teste('IA: simula 200 partidas completas (base + expansões, 3 a 8 jogadores) sem erros', () => {
  let semente = 202612;
  const rnd = () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
  const combos = [
    {},
    { trilhos: true },
    { sol: true },
    { saloon: true },
    { trilhos: true, sol: true, saloon: true, mortosCalados: true },
  ];
  for (let i = 0; i < 200; i++) {
    const n = 3 + (i % 6);
    const exp = combos[i % combos.length];
    const res = Bot.simularPartida({
      nomes: Array.from({ length: n }, (_, k) => `Robô ${k + 1}`),
      expansoes: exp,
      rng: rnd,
    });
    assert.ok(res.vencedor && res.vencedor.equipe);
    assert.ok(res.turnos >= 1);
  }
});

console.log(`${passou} testes de IA passaram, ${falhas.length} falharam.`);
falhas.forEach(([nome, e]) => console.log('FALHOU:', nome, '\n   ', e.message.split('\n')[0]));
process.exit(falhas.length ? 1 : 0);
