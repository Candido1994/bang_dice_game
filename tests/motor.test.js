/* Testes do motor de regras. Rode: node tests/motor.test.js */
'use strict';
const assert = require('assert');
const { Jogo, distancia, alcancesDoTiro } = require('../js/motor.js');
const CFG = require('../js/config.js');

let passou = 0;
const falhas = [];
function teste(nome, fn) {
  try { fn(); passou++; } catch (e) { falhas.push([nome, e]); }
}

/* rng roteirizado: devolve a face desejada em cada chamada */
function seq(faces) {
  let i = 0;
  return () => {
    const f = faces[i++];
    if (f === undefined) throw new Error('rng esgotado');
    return (CFG.FACES.indexOf(f) + 0.5) / CFG.FACES.length;
  };
}
const PAPEIS = {
  3: ['delegado', 'foraDaLei', 'renegado'],
  4: ['xerife', 'foraDaLei', 'renegado', 'foraDaLei'],
  5: ['xerife', 'foraDaLei', 'delegado', 'renegado', 'foraDaLei'],
  6: ['xerife', 'foraDaLei', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei'],
  8: ['xerife', 'foraDaLei', 'delegado', 'renegado', 'foraDaLei', 'foraDaLei', 'renegado', 'delegado'],
};
// "jourdonnais" é o personagem neutro padrão nos testes (só afeta Índios).
function mk(n, pers = {}, papeis) {
  const ps = papeis || PAPEIS[n];
  const ids = ps.map((_, i) => pers[i] || 'jourdonnais');
  const g = Jogo.criar({ nomes: ps.map((_, i) => 'J' + i), papeis: ps, personagens: ids });
  return g;
}
// rola a primeira vez com 5 faces
function rolar(g, faces) { g.rng = seq(faces); const r = g.rolar(); assert.ok(r.ok, r.erro); }
function ok(r) { assert.ok(r.ok, r.erro); }
function resolverCom(g, respostas) {
  ok(g.finalizarRolagem());
  for (const r of respostas) { ok(g.responder(r)); }
}
const NEUTRO = ['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja'];

// ---------- preparação ----------
teste('preparação: distribuição de papéis por nº de jogadores (p.1)', () => {
  for (let n = 4; n <= 8; n++) {
    const g = Jogo.criar({ nomes: Array.from({ length: n }, (_, i) => 'J' + i) });
    const cont = {};
    g.jogadores.forEach((j) => { cont[j.papel] = (cont[j.papel] || 0) + 1; });
    const esperado = {};
    CFG.DISTRIBUICAO[n].forEach((p) => { esperado[p] = (esperado[p] || 0) + 1; });
    assert.deepStrictEqual(cont, esperado);
    assert.strictEqual(g.jogadorAtual.papel, 'xerife'); // Xerife começa
    assert.ok(g.jogadores.find((j) => j.papel === 'xerife').papelVisivel);
    assert.ok(g.jogadores.filter((j) => j.papel !== 'xerife').every((j) => !j.papelVisivel));
  }
});
teste('preparação: Xerife ganha +2 de vida', () => {
  const g = mk(4, { 0: 'jourdonnais' });
  assert.strictEqual(g.jogadores[0].vida, 9);
  assert.strictEqual(g.jogadores[1].vida, 7);
});
teste('preparação: 3 jogadores com papéis públicos e Delegado começa (p.2)', () => {
  const g = Jogo.criar({ nomes: ['A', 'B', 'C'] });
  assert.ok(g.jogadores.every((j) => j.papelVisivel));
  assert.strictEqual(g.jogadorAtual.papel, 'delegado');
});
teste('preparação: nº inválido de jogadores', () => {
  assert.throws(() => Jogo.criar({ nomes: ['A', 'B'] }));
  assert.throws(() => Jogo.criar({ nomes: Array(9).fill('x') }));
});
teste('16 personagens base e 22 de expansões configurados (p.2)', () => {
  assert.strictEqual(CFG.PERSONAGENS.filter((c) => !c.pacote).length, 16);
  assert.strictEqual(CFG.PERSONAGENS.length, 38);
});

// ---------- rolagem ----------
teste('limite de 3 rolagens e dado travado não é rolado (p.1)', () => {
  const g = mk(4);
  rolar(g, ['tiro1', 'tiro1', 'tiro1', 'tiro1', 'tiro1']);
  ok(g.alternarTrava(0));
  g.rng = seq(['gatling', 'gatling', 'gatling', 'gatling']);
  ok(g.rolar());
  assert.strictEqual(g.dados[0].face, 'tiro1');
  assert.strictEqual(g.dados[1].face, 'gatling');
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.rolar());
  assert.strictEqual(g.rolar().ok, false); // 4ª rolagem
});
teste('Lucky Duke tem 4 rolagens (p.2)', () => {
  const g = mk(4, { 0: 'luckyDuke' });
  rolar(g, NEUTRO);
  for (let i = 0; i < 3; i++) { g.rng = seq(NEUTRO); ok(g.rolar()); }
  assert.strictEqual(g.rolar().ok, false);
});
teste('não pode travar antes de rolar nem resolver sem rolar', () => {
  const g = mk(4);
  assert.strictEqual(g.alternarTrava(0).ok, false);
  assert.strictEqual(g.finalizarRolagem().ok, false);
});
teste('terceira rolagem pode re-rolar dados que ficaram travados antes (p.1)', () => {
  const g = mk(4);
  rolar(g, ['tiro1', 'tiro1', 'tiro1', 'tiro1', 'tiro1']);
  ok(g.alternarTrava(0));
  g.rng = seq(['gatling', 'gatling', 'gatling', 'gatling']); ok(g.rolar());
  ok(g.alternarTrava(0)); // destrava
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']); ok(g.rolar());
  assert.ok(g.dados.every((d) => d.face === 'cerveja'));
});

// ---------- flechas / índios ----------
teste('Flecha: pega na hora e pode ser re-rolada (p.1)', () => {
  const g = mk(4);
  rolar(g, ['flecha', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  assert.strictEqual(g.jogadores[0].flechas, 1);
  assert.strictEqual(g.pilhaFlechas, 8);
  [1, 2, 3, 4].forEach((i) => ok(g.alternarTrava(i)));
  g.rng = seq(['flecha']); ok(g.rolar()); // re-rola a flecha e tira flecha de novo
  assert.strictEqual(g.jogadores[0].flechas, 2);
});
teste('Ataque dos Índios: exemplo do manual (p.1)', () => {
  const g = mk(5);
  const x = g.jogadores[0];
  x.flechas = 1; g.pilhaFlechas = 1;
  g.jogadores[1].flechas = 4; g.jogadores[2].flechas = 3; // total 9
  x.vida = 6;
  // Jourdonnais (neutro) perde no máximo 1: use personagem sem limite no Xerife
  const h = Jogo.criar({ nomes: ['A', 'B', 'C', 'D', 'E'], papeis: PAPEIS[5], personagens: ['bartCassidy', 'elGringo', 'elGringo', 'elGringo', 'elGringo'] });
  const s = h.jogadores[0];
  s.flechas = 1; s.vida = 6; h.pilhaFlechas = 1; h.jogadores[1].flechas = 4; h.jogadores[2].flechas = 3;
  h.rng = seq(['flecha', 'flecha', 'cerveja', 'cerveja', 'cerveja']); ok(h.rolar());
  assert.strictEqual(s.vida, 4); // perdeu 2, como no manual
  assert.strictEqual(s.flechas, 1);
  assert.strictEqual(h.pilhaFlechas, 8);
  assert.strictEqual(h.jogadores[1].flechas, 0);
  assert.strictEqual(h.jogadores[1].vida, 3); // 7 - 4
  assert.strictEqual(h.jogadores[2].vida, 4); // 7 - 3
});
teste('Jourdonnais perde no máximo 1 vida para índios (p.2)', () => {
  const g = mk(4, { 1: 'jourdonnais' });
  g.jogadores[1].flechas = 5; g.pilhaFlechas = 1; g.jogadores[0].personagem = 'elGringo';
  rolar(g, ['flecha', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  assert.strictEqual(g.jogadores[1].vida, 6);
});
teste('Índios eliminam o jogador da vez e o turno acaba (A6)', () => {
  const g = mk(4, { 0: 'elGringo' });
  const s = g.jogadores[0]; s.vida = 1; g.pilhaFlechas = 1;
  g.jogadores[2].flechas = 0;
  rolar(g, ['flecha', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  // Xerife tem 1 flecha e perde a última vida
  assert.strictEqual(s.vivo, false);
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});

// ---------- dinamite ----------
teste('3 dinamites: perde 1 vida e não rola mais (p.1)', () => {
  const g = mk(4);
  rolar(g, ['dinamite', 'dinamite', 'dinamite', 'cerveja', 'cerveja']);
  assert.strictEqual(g.rolar().ok, false);
  resolverCom(g, [0, 0]); // duas cervejas no próprio Xerife (vida máx. 9; perdeu 1 antes)
  assert.strictEqual(g.jogadores[0].vida, 9);
});
teste('Dinamite não pode ser re-rolada nem travada (p.1)', () => {
  const g = mk(4);
  rolar(g, ['dinamite', 'dinamite', 'cerveja', 'cerveja', 'cerveja']);
  assert.strictEqual(g.alternarTrava(0).ok, false);
  g.rng = seq(['tiro1', 'tiro1', 'tiro1']); ok(g.rolar());
  assert.strictEqual(g.dados[0].face, 'dinamite');
  assert.strictEqual(g.dados[1].face, 'dinamite');
});
teste('Dinamite eliminando o jogador da vez encerra o turno sem resolver o resto', () => {
  const g = mk(4);
  g.jogadores[0].vida = 1;
  rolar(g, ['dinamite', 'dinamite', 'dinamite', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.strictEqual(g.jogadores[0].vivo, false);
  assert.ok(g.vencedor); // Xerife morto
});
teste('Dinamite com vida >1 não elimina e demais dados valem (p.1)', () => {
  const g = mk(4);
  rolar(g, ['dinamite', 'dinamite', 'dinamite', 'tiro1', 'cerveja']);
  ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1 })); // tiro
  ok(g.responder(0)); // cerveja
  assert.strictEqual(g.jogadores[1].vida, 6);
  assert.strictEqual(g.jogadores[0].vida, 9);
});
teste('Black Jack re-rola dinamite se <3 (p.2) mas não com 3+', () => {
  const g = mk(4, { 0: 'blackJack' });
  rolar(g, ['dinamite', 'dinamite', 'tiro1', 'tiro1', 'tiro1']);
  g.rng = seq(['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']); ok(g.rolar());
  assert.ok(g.dados.every((d) => d.face === 'cerveja'));
  const h = mk(4, { 0: 'blackJack' });
  rolar(h, ['dinamite', 'dinamite', 'dinamite', 'tiro1', 'tiro1']);
  assert.strictEqual(h.rolar().ok, false);
});

// ---------- tiros ----------
teste('Tiro 1: só vizinhos (p.1)', () => {
  const g = mk(6);
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.deepStrictEqual(g.pendente.opcoes.map((o) => o.id).sort(), [1, 5]);
  assert.strictEqual(g.responder({ alvo: 3 }).ok, false);
  ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.jogadores[1].vida, 6);
});
teste('Tiro 2: exatamente 2 lugares (p.1)', () => {
  const g = mk(6);
  rolar(g, ['tiro2', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.deepStrictEqual(g.pendente.opcoes.map((o) => o.id).sort(), [2, 4]);
});
teste('Tiro 2 com 3 vivos vale como Tiro 1 (p.1)', () => {
  const g = mk(6);
  [1, 2, 4].forEach((i) => { g.jogadores[i].vivo = false; g.jogadores[i].vida = 0; });
  rolar(g, ['tiro2', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.deepStrictEqual(g.pendente.opcoes.map((o) => o.id).sort(), [3, 5]);
});
teste('Alcance ignora eliminados (p.1)', () => {
  const g = mk(6);
  g.jogadores[1].vivo = false; g.jogadores[1].vida = 0;
  assert.strictEqual(distancia(g.jogadores, 0, 2), 1);
  assert.strictEqual(distancia(g.jogadores, 0, 4), 2); // 0,2,3,4,5: 4 está a 2 pela esquerda
});
teste('2 jogadores restantes: Tiro 2 atinge o outro (p.1)', () => {
  const g = mk(4);
  [1, 2].forEach((i) => { g.jogadores[i].vivo = false; g.jogadores[i].vida = 0; });
  rolar(g, ['tiro2', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.deepStrictEqual(g.pendente.opcoes.map((o) => o.id), [3]);
});
teste('Tiros são atribuídos e resolvidos juntos; pode exceder a vida do alvo (p.1)', () => {
  const g = mk(5);
  g.jogadores[1].vida = 2;
  rolar(g, ['tiro1', 'tiro1', 'tiro1', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1 }));
  ok(g.responder({ alvo: 1 }));
  ok(g.responder({ alvo: 4 }));
  assert.strictEqual(g.jogadores[1].vivo, false);
  assert.strictEqual(g.jogadores[4].vida, 6);
});
teste('Rose Doolan alcança um lugar além (p.2)', () => {
  assert.deepStrictEqual(alcancesDoTiro('roseDoolan', 'tiro1', 6), [1, 2]);
  assert.deepStrictEqual(alcancesDoTiro('roseDoolan', 'tiro2', 6), [2, 3]);
  assert.deepStrictEqual(alcancesDoTiro('jourdonnais', 'tiro1', 6), [1]);
});
teste('Calamity Janet usa Tiro 1 como 2 e vice-versa (p.2)', () => {
  assert.deepStrictEqual(alcancesDoTiro('calamityJanet', 'tiro1', 6), [1, 2]);
  assert.deepStrictEqual(alcancesDoTiro('calamityJanet', 'tiro2', 6), [1, 2]);
});
teste('Slab the Killer dobra um tiro com Cerveja, que não cura (p.2)', () => {
  const g = mk(5, { 0: 'slabTheKiller' });
  g.jogadores[0].vida = 5;
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.ok(g.pendente.podeDobrar);
  ok(g.responder({ alvo: 1, dobrar: true }));
  assert.strictEqual(g.jogadores[1].vida, 5); // 7 - 2
  // 3 cervejas restantes
  ok(g.responder(0)); ok(g.responder(0)); ok(g.responder(0));
  assert.strictEqual(g.jogadores[0].vida, 8);
});
teste('Slab só dobra uma vez por turno e exige Cerveja (p.2)', () => {
  const g = mk(5, { 0: 'slabTheKiller' });
  rolar(g, ['tiro1', 'tiro1', 'cerveja', 'cerveja', 'gatling']);
  ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1, dobrar: true }));
  assert.strictEqual(g.pendente.podeDobrar, false);
  assert.strictEqual(g.responder({ alvo: 4, dobrar: true }).ok, false);
  const h = mk(5, { 0: 'jourdonnais' });
  rolar(h, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(h.finalizarRolagem());
  assert.strictEqual(h.responder({ alvo: 1, dobrar: true }).ok, false);
});

// ---------- cerveja ----------
teste('Cerveja cura qualquer jogador, inclusive o próprio (p.1)', () => {
  const g = mk(4);
  g.jogadores[2].vida = 3; g.jogadores[0].vida = 5;
  rolar(g, ['cerveja', 'cerveja', 'tiro1', 'tiro1', 'tiro1']);
  ok(g.finalizarRolagem());
  ok(g.responder({ alvo: 1 })); ok(g.responder({ alvo: 1 })); ok(g.responder({ alvo: 3 }));
  ok(g.responder(2)); ok(g.responder(0));
  assert.strictEqual(g.jogadores[2].vida, 4);
  assert.strictEqual(g.jogadores[0].vida, 6);
});
teste('Cerveja não passa da vida máxima e é desperdiçada (p.1)', () => {
  const g = mk(4);
  rolar(g, ['cerveja', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  assert.strictEqual(g.jogadores[0].vida, g.jogadores[0].vidaMax);
});
teste('Cerveja em jogador eliminado é inválida (A4)', () => {
  const g = mk(4);
  g.jogadores[1].vivo = false; g.jogadores[1].vida = 0;
  rolar(g, NEUTRO);
  ok(g.finalizarRolagem());
  assert.strictEqual(g.responder(1).ok, false);
});
teste('Jesse Jones ganha 2 com ≤4 vidas; duas cervejas com 4 vidas = +4 (p.2)', () => {
  const g = mk(4, { 0: 'jesseJones' });
  g.jogadores[0].vida = 4;
  rolar(g, ['cerveja', 'cerveja', 'gatling', 'gatling', 'dinamite']);
  ok(g.finalizarRolagem());
  ok(g.responder(0)); ok(g.responder(0));
  assert.strictEqual(g.jogadores[0].vida, 8);
  const h = mk(4, { 0: 'jesseJones' });
  h.jogadores[0].vida = 6;
  rolar(h, ['cerveja', 'gatling', 'gatling', 'dinamite', 'dinamite']);
  ok(h.finalizarRolagem()); ok(h.responder(0));
  assert.strictEqual(h.jogadores[0].vida, 7);
});

// ---------- gatling ----------
teste('Gatling com 3: todos os outros perdem 1 e descarta flechas (p.1)', () => {
  const g = mk(4);
  g.jogadores[0].flechas = 2; g.pilhaFlechas = 7;
  rolar(g, ['gatling', 'gatling', 'gatling', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder(0)); ok(g.responder(0));
  assert.deepStrictEqual(g.jogadores.map((j) => j.vida), [9, 6, 6, 6]);
  assert.strictEqual(g.jogadores[0].flechas, 0);
  assert.strictEqual(g.pilhaFlechas, 9);
});
teste('Gatling com 2 não ativa (p.1)', () => {
  const g = mk(4);
  rolar(g, ['gatling', 'gatling', 'cerveja', 'cerveja', 'dinamite']);
  ok(g.finalizarRolagem()); ok(g.responder(0)); ok(g.responder(0));
  assert.deepStrictEqual(g.jogadores.map((j) => j.vida), [9, 7, 7, 7]);
});
teste('Paul Regret imune à Gatling (p.2)', () => {
  const g = mk(4, { 1: 'paulRegret' });
  rolar(g, ['gatling', 'gatling', 'gatling', 'gatling', 'gatling']);
  ok(g.finalizarRolagem());
  assert.strictEqual(g.jogadores[1].vida, 9);
  assert.strictEqual(g.jogadores[2].vida, 6);
});
teste('Willy the Kid ativa com 2 e só uma vez (p.2)', () => {
  const g = mk(4, { 0: 'willyTheKid' });
  rolar(g, ['gatling', 'gatling', 'gatling', 'gatling', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder(0));
  assert.strictEqual(g.jogadores[2].vida, 6); // só 1 dano mesmo com 4 Gatlings
  assert.strictEqual(g.jogadores[1].vida, 6); // só 1 dano
});
teste('Kit Carlson descarta flechas por Gatling (p.2)', () => {
  const g = mk(4, { 0: 'kitCarlson' });
  g.jogadores[1].flechas = 2; g.jogadores[0].flechas = 1; g.pilhaFlechas = 6;
  rolar(g, ['gatling', 'gatling', 'gatling', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  ok(g.responder(0)); ok(g.responder(0)); // cervejas vêm antes da Gatling (p. 1)
  assert.strictEqual(g.pendente.tipo, 'kit');
  assert.strictEqual(g.responder([1, 1, 1]).ok, false); // só tem 2
  ok(g.responder([1, 1]));
  assert.strictEqual(g.jogadores[1].flechas, 0);
  assert.strictEqual(g.pilhaFlechas, 9);
  assert.strictEqual(g.jogadores[1].vida, 6); // 7 - 1
});

// ---------- habilidades ----------
teste('Bart Cassidy troca vida por flecha, nunca a última (p.2)', () => {
  const g = mk(4, { 1: 'bartCassidy' });
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.pendente.tipo, 'bart');
  assert.strictEqual(g.responder(5).ok, false);
  ok(g.responder(1));
  assert.strictEqual(g.jogadores[1].vida, 8);
  assert.strictEqual(g.jogadores[1].flechas, 1);
  const h = mk(4, { 1: 'bartCassidy' });
  h.pilhaFlechas = 1;
  rolar(h, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(h.finalizarRolagem()); ok(h.responder({ alvo: 1 }));
  assert.notStrictEqual(h.pendente.tipo, 'bart');
  assert.strictEqual(h.jogadores[1].vida, 7);
});
teste('El Gringo: atacante pega flecha (p.2)', () => {
  const g = mk(4, { 1: 'elGringo' });
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.jogadores[0].flechas, 1);
});
teste('Pedro Ramirez descarta flecha ao perder vida (p.2)', () => {
  const g = mk(4, { 1: 'pedroRamirez' });
  g.jogadores[1].flechas = 2; g.pilhaFlechas = 7;
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.pendente.tipo, 'pedro');
  ok(g.responder(1));
  assert.strictEqual(g.jogadores[1].flechas, 1);
  assert.strictEqual(g.jogadores[1].vida, 7);
});
teste('Sid Ketchum cura alguém no início do turno (p.2)', () => {
  const g = mk(4, { 0: 'sidKetchum' });
  assert.strictEqual(g.pendente.tipo, 'sid');
  g.jogadores[2].vida = 3;
  ok(g.responder(2));
  assert.strictEqual(g.jogadores[2].vida, 4);
  assert.strictEqual(g.pendente.tipo, 'rolando');
});
teste('Suzy Lafayette ganha 2 sem tiros, só ao final (p.2)', () => {
  const g = mk(4, { 0: 'suzyLafayette' });
  g.jogadores[0].vida = 3;
  rolar(g, ['gatling', 'gatling', 'dinamite', 'dinamite', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder(1));
  assert.strictEqual(g.jogadores[0].vida, 5);
  const h = mk(4, { 0: 'suzyLafayette' });
  h.jogadores[0].vida = 3;
  rolar(h, ['tiro1', 'dinamite', 'dinamite', 'cerveja', 'cerveja']);
  ok(h.finalizarRolagem()); ok(h.responder({ alvo: 1 })); ok(h.responder(3)); ok(h.responder(3));
  assert.strictEqual(h.jogadores[0].vida, 3);
});
teste('Vulture Sam ganha 2 por eliminação; não se morrer junto (p.2)', () => {
  const g = mk(5, { 2: 'vultureSam' });
  g.jogadores[2].vida = 3;
  g.jogadores[1].vida = 1;
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder({ alvo: 1 }));
  assert.strictEqual(g.jogadores[2].vida, 5);
  const h = mk(5, { 2: 'vultureSam' });
  h.jogadores[2].vida = 1; h.jogadores[1].vida = 1; h.jogadores[3].vida = 1;
  rolar(h, ['gatling', 'gatling', 'gatling', 'cerveja', 'cerveja']);
  ok(h.finalizarRolagem()); ok(h.responder(0)); ok(h.responder(0));
  assert.strictEqual(h.jogadores[2].vivo, false);
  assert.strictEqual(h.jogadores[2].vida, 0);
});

// ---------- vitória ----------
function eliminar(g, ...ids) { ids.forEach((i) => { g.jogadores[i].vida = 0; }); g._eliminar(); }
teste('vitória: Xerife eliminado, Fora-da-lei vencem (p.1)', () => {
  const g = mk(5);
  eliminar(g, 0);
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});
teste('vitória: Xerife eliminado e Renegado sozinho vence (p.1)', () => {
  const g = mk(5);
  eliminar(g, 1, 2, 4);
  assert.strictEqual(g.vencedor, null);
  eliminar(g, 0);
  assert.strictEqual(g.vencedor.equipe, 'renegado');
});
teste('vitória: Xerife eliminado com Delegado vivo e Fora-da-lei já mortos: Fora-da-lei vencem (p.1)', () => {
  const g = mk(5);
  eliminar(g, 1, 4);
  assert.strictEqual(g.vencedor, null); // Renegado vivo: continua
  eliminar(g, 0);
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});
teste('vitória: todos Fora-da-lei e Renegados eliminados, Xerife/Delegados vencem (p.1)', () => {
  const g = mk(5);
  eliminar(g, 1, 4);
  assert.strictEqual(g.vencedor, null);
  eliminar(g, 3);
  assert.strictEqual(g.vencedor.equipe, 'xerife');
  assert.deepStrictEqual(g.vencedor.ids.sort(), [0, 2]);
});
teste('vitória: Fora-da-lei morrem mas Renegado vivo, jogo continua (p.1)', () => {
  const g = mk(5);
  eliminar(g, 1, 4);
  assert.strictEqual(g.vencedor, null);
});
teste('vitória: eliminação simultânea de todos, Fora-da-lei vencem (p.1)', () => {
  const g = mk(5);
  eliminar(g, 0, 1, 2, 3, 4);
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});
teste('vitória 8 jogadores: Xerife cai com dois Renegados vivos, Fora-da-lei vencem (p.1)', () => {
  const g = mk(8);
  eliminar(g, 1, 4, 5, 2, 7);
  assert.strictEqual(g.vencedor, null);
  eliminar(g, 0);
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});
teste('vitória 8 jogadores: Renegados vivos, Xerife eliminado e um Renegado morto antes: o último vence', () => {
  const g = mk(8);
  eliminar(g, 1, 4, 5, 2, 7, 6);
  eliminar(g, 0);
  assert.strictEqual(g.vencedor.equipe, 'renegado');
});
teste('múltiplas eliminações no mesmo turno por Gatling (p.1)', () => {
  const g = mk(4);
  g.jogadores[1].vida = 1; g.jogadores[3].vida = 1;
  rolar(g, ['gatling', 'gatling', 'gatling', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder(0)); ok(g.responder(0));
  assert.strictEqual(g.vencedor, null); // Renegado (2) restou, Fora-da-lei mortos
  assert.strictEqual(g.jogadores[1].vivo, false);
  assert.strictEqual(g.jogadores[3].vivo, false);
  assert.strictEqual(g.jogadores[1].papelVisivel, true);
});
teste('passar a vez pula eliminados (p.1)', () => {
  const g = mk(5);
  g.jogadores[1].vivo = false; g.jogadores[1].vida = 0;
  rolar(g, NEUTRO); ok(g.finalizarRolagem());
  for (let i = 0; i < 5; i++) ok(g.responder(0));
  ok(g.passarVez());
  assert.strictEqual(g.atual, 2);
});
teste('Gatling elimina o último oponente e o turno encerra com vitória', () => {
  const g = mk(4);
  g.jogadores[1].vida = 1; g.jogadores[2].vida = 1; g.jogadores[3].vida = 1;
  rolar(g, ['gatling', 'gatling', 'gatling', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem()); ok(g.responder(0)); ok(g.responder(0));
  assert.strictEqual(g.vencedor.equipe, 'xerife');
  assert.strictEqual(g.fase, 'fim');
});

// ---------- 3 jogadores (p.2) ----------
function mk3(pers = {}) {
  // J0 Delegado, J1 Fora-da-lei, J2 Renegado
  return mk(3, pers);
}
teste('3 jogadores: Delegado elimina pessoalmente o Renegado e vence (p.2)', () => {
  const g = mk3();
  g.jogadores[2].vida = 1;
  rolar(g, ['tiro1', 'cerveja', 'cerveja', 'cerveja', 'cerveja']);
  ok(g.finalizarRolagem());
  assert.deepStrictEqual(g.pendente.opcoes.map((o) => o.id).sort(), [1, 2]);
  ok(g.responder({ alvo: 2 }));
  assert.strictEqual(g.vencedor.equipe, 'delegado');
});
teste('3 jogadores: alvo morto por terceiro, sobreviventes lutam até o fim (p.2)', () => {
  const g = mk3();
  g.jogadores[2].ultimoAtacante = 1; // Fora-da-lei matou o Renegado
  g.jogadores[2].vida = 0; g._eliminar();
  assert.strictEqual(g.vencedor, null); // Delegado não vence
  g.jogadores[1].ultimoAtacante = 0; g.jogadores[1].vida = 0; g._eliminar();
  assert.strictEqual(g.vencedor.equipe, 'solo');
  assert.deepStrictEqual(g.vencedor.ids, [0]);
});
teste('3 jogadores: Fora-da-lei elimina o Delegado pessoalmente e vence (p.2)', () => {
  const g = mk3();
  g.jogadores[0].ultimoAtacante = 1; g.jogadores[0].vida = 0; g._eliminar();
  assert.strictEqual(g.vencedor.equipe, 'foraDaLei');
});
teste('3 jogadores: morte por índios/dinamite não conta como eliminação pessoal (p.2)', () => {
  const g = mk3();
  g.jogadores[2].ultimoAtacante = null; g.jogadores[2].vida = 0; g._eliminar();
  assert.strictEqual(g.vencedor, null);
});

// ---------- robustez: partidas aleatórias ----------
teste('simulação: 400 partidas aleatórias terminam sem erros', () => {
  let semente = 12345;
  const rnd = () => { semente = (semente * 1664525 + 1013904223) % 4294967296; return semente / 4294967296; };
  for (let partida = 0; partida < 400; partida++) {
    const n = 3 + (partida % 6);
    const g = Jogo.criar({ nomes: Array.from({ length: n }, (_, i) => 'J' + i), rng: rnd });
    let passos = 0;
    while (!g.vencedor) {
      if (++passos > 20000) throw new Error('partida travada');
      const pd = g.pendente;
      const alt = (r) => assert.ok(r.ok, `${r.erro} pend=${pd.tipo} partida=${partida}`);
      switch (pd.tipo) {
        case 'rolando':
          if (g.rolagens === 0) alt(g.rolar());
          else if (rnd() < 0.5 && g.rolagens < g.maxRolagens && !g.bloqueado) {
            g.dados.forEach((d, i) => { if (!g.dadoFixo(i)) d.travado = rnd() < 0.4; });
            const r = g.rolar();
            if (!r.ok) { g.dados.forEach((d) => { d.travado = false; }); g.rolar(); }
          } else alt(g.finalizarRolagem());
          break;
        case 'sid': case 'cerveja': alt(g.responder(pd.opcoes[Math.floor(rnd() * pd.opcoes.length)])); break;
        case 'tiro': alt(g.responder({ alvo: pd.opcoes[Math.floor(rnd() * pd.opcoes.length)].id, dobrar: pd.podeDobrar && rnd() < 0.5 })); break;
        case 'bart': case 'pedro': alt(g.responder(Math.floor(rnd() * (pd.max + 1)))); break;
        case 'kit': alt(g.responder(rnd() < 0.5 ? [] : [pd.opcoes[0].id])); break;
        case 'fimTurno': alt(g.passarVez()); break;
        default: throw new Error('pendente desconhecido ' + pd.tipo);
      }
      assert.ok(g.jogadores.every((j) => j.vida <= j.vidaMax && j.vida >= 0 && j.flechas >= 0), 'vida/flechas inválidas: ' + JSON.stringify(g.jogadores.map((j) => [j.vida, j.flechas])) + ' ' + pd.tipo);
      assert.strictEqual(g.pilhaFlechas + g.jogadores.reduce((s, j) => s + j.flechas, 0), 9);
    }
  }
});

console.log(`${passou} testes passaram, ${falhas.length} falharam.`);
falhas.forEach(([nome, e]) => console.log('FALHOU:', nome, '\n   ', e.message.split('\n')[0]));
process.exit(falhas.length ? 1 : 0);
