#!/usr/bin/env node
/* Simulador de partidas em linha de comando (usa a IA tática de js/bot.js).
 * Exemplos:
 *   node simular.js                           (100 partidas, 6 jogadores, jogo base)
 *   node simular.js 200 7 trilhos sol saloon  (200 partidas, 7 jogadores, 3 expansões)
 *   node simular.js 1 6 trilhos --log         (1 partida detalhada imprimindo o log completo) */
'use strict';
const Bot = require('./js/bot.js');
const T = require('./js/textos.js');

const args = process.argv.slice(2);
const qtdPartidas = Math.max(1, parseInt(args[0], 10) || 100);
const qtdJogadores = Math.min(8, Math.max(3, parseInt(args[1], 10) || 6));
const mostrarLog = args.includes('--log');
const exp = {
  trilhos: args.includes('trilhos') || args.includes('todas'),
  sol: args.includes('sol') || args.includes('todas'),
  saloon: args.includes('saloon') || args.includes('todas'),
  mortosCalados: args.includes('mortosCalados'),
};

const nomes = Array.from({ length: qtdJogadores }, (_, i) => `Robô ${i + 1}`);
const vitorias = {};
let somaTurnos = 0;
let somaRodadas = 0;

for (let i = 0; i < qtdPartidas; i++) {
  const res = Bot.simularPartida({ nomes, expansoes: exp });
  const eq = res.vencedor.equipe;
  vitorias[eq] = (vitorias[eq] || 0) + 1;
  somaTurnos += res.turnos;
  somaRodadas += res.rodadas;
  if (mostrarLog && i === 0) {
    console.log(res.jogo.log.join('\n'));
    console.log('\n--- Papéis finais ---');
    res.jogo.jogadores.forEach((j) => {
      console.log(`- ${j.nome} (${j.personagem}) — ${T.papeis[j.papel].nome} ${j.vivo ? '[vivo]' : '[eliminado]'}`);
    });
    console.log('');
  }
}

const ativas = ['trilhos', 'sol', 'saloon'].filter((k) => exp[k]).map((k) => T.pacotes[k].nome);
console.log(`Simulação: ${qtdPartidas} partida(s), ${qtdJogadores} jogadores, modo: ${ativas.length ? ativas.join(' + ') : 'Jogo base'}`);
console.log(`Média: ${(somaTurnos / qtdPartidas).toFixed(1)} turnos / ${(somaRodadas / qtdPartidas).toFixed(1)} rodadas`);
console.log('Vitórias:');
Object.entries(vitorias)
  .sort((a, b) => b[1] - a[1])
  .forEach(([eq, n]) => {
    const pct = ((n / qtdPartidas) * 100).toFixed(1);
    console.log(`  - ${T.fim.titulos[eq] || eq}: ${n} (${pct}%)`);
  });
