/* Dados do jogo (configuração). Sem textos de interface: os textos ficam em textos.js.
 * Referências "p. N" = página do PDF "BANG! Dice Game_Rules_ENG.pdf". */
(function (root) {
  'use strict';
  const CONFIG = {
    MIN_JOGADORES: 3,
    MAX_JOGADORES: 8,
    NUM_DADOS: 5, // p. 1
    ROLAGENS_BASE: 3, // 1 rolagem + 2 re-rolagens (p. 1)
    TOTAL_FLECHAS: 9, // p. 1
    BONUS_XERIFE: 2, // p. 1: Xerife joga com 2 balas a mais

    // Hipótese A2 (confirmada): cada dado tem uma face de cada símbolo (p. 1: "seis símbolos diferentes")
    FACES: ['flecha', 'dinamite', 'tiro1', 'tiro2', 'cerveja', 'gatling'],
    SIMBOLOS: {
      flecha: '🏹', dinamite: '🧨', tiro1: '🎯1', tiro2: '🎯2', cerveja: '🍺', gatling: '🔫',
      locomotiva: '🚂', blindagem: '🛡️', pepita: '💰', descarrilamento: '💥',
      ceuLimpo: '☀️', tempestade: '🌪️', miragem: '🏜️', seca: '🥵', calor: '🔥',
    },

    // Distribuição de papéis por número de jogadores (p. 1)
    DISTRIBUICAO: {
      4: ['xerife', 'renegado', 'foraDaLei', 'foraDaLei'],
      5: ['xerife', 'renegado', 'foraDaLei', 'foraDaLei', 'delegado'],
      6: ['xerife', 'renegado', 'foraDaLei', 'foraDaLei', 'foraDaLei', 'delegado'],
      7: ['xerife', 'renegado', 'foraDaLei', 'foraDaLei', 'foraDaLei', 'delegado', 'delegado'],
      8: ['xerife', 'renegado', 'renegado', 'foraDaLei', 'foraDaLei', 'foraDaLei', 'delegado', 'delegado'],
    },
    // Regras especiais de 3 jogadores (p. 2): papéis públicos
    PAPEIS_3: ['delegado', 'foraDaLei', 'renegado'],
    // Quem é o alvo de cada papel no modo de 3 jogadores (p. 2)
    ALVO_3: { delegado: 'renegado', renegado: 'foraDaLei', foraDaLei: 'delegado' },

    // Personagens (p. 2). "vida" é a vida inicial (sem o bônus do Xerife).
    PERSONAGENS: [
      { id: 'bartCassidy', nome: 'Bart Cassidy', vida: 8 },
      { id: 'blackJack', nome: 'Black Jack', vida: 8 },
      { id: 'calamityJanet', nome: 'Calamity Janet', vida: 8 },
      { id: 'elGringo', nome: 'El Gringo', vida: 7 },
      { id: 'jesseJones', nome: 'Jesse Jones', vida: 9 },
      { id: 'jourdonnais', nome: 'Jourdonnais', vida: 7 },
      { id: 'kitCarlson', nome: 'Kit Carlson', vida: 7 },
      { id: 'luckyDuke', nome: 'Lucky Duke', vida: 8 },
      { id: 'paulRegret', nome: 'Paul Regret', vida: 9 },
      { id: 'pedroRamirez', nome: 'Pedro Ramirez', vida: 8 },
      { id: 'roseDoolan', nome: 'Rose Doolan', vida: 9 },
      { id: 'sidKetchum', nome: 'Sid Ketchum', vida: 8 },
      { id: 'slabTheKiller', nome: 'Slab the Killer', vida: 8 },
      { id: 'suzyLafayette', nome: 'Suzy Lafayette', vida: 8 },
      { id: 'vultureSam', nome: 'Vulture Sam', vida: 9 },
      { id: 'willyTheKid', nome: 'Willy the Kid', vida: 8 },
      // Pacote Trilhos de Ferro
      { id: 'caseyJones', nome: 'Casey Jones', vida: 8, pacote: 'trilhos' },
      { id: 'eliForja', nome: 'Eli Forja', vida: 9, pacote: 'trilhos' },
      { id: 'clementineTrilhos', nome: 'Clementine Trilhos', vida: 8, pacote: 'trilhos' },
      { id: 'blackMesaKid', nome: 'Black Mesa Kid', vida: 7, pacote: 'trilhos' },
      { id: 'padreIgnacio', nome: 'Padre Ignacio', vida: 8, pacote: 'trilhos' },
      { id: 'tomTelegrafista', nome: 'Tom Telegrafista', vida: 8, pacote: 'trilhos' },
      { id: 'rositaBlindada', nome: 'Rosita Blindada', vida: 9, pacote: 'trilhos' },
      { id: 'rattlesnakeJoe', nome: 'Rattlesnake Joe', vida: 7, pacote: 'trilhos' },
      // Pacote Sol a Pino
      { id: 'dustyRhodes', nome: 'Dusty Rhodes', vida: 7, pacote: 'sol' },
      { id: 'missMiragem', nome: 'Miss Miragem', vida: 8, pacote: 'sol' },
      { id: 'tiaMarisol', nome: 'Tia Marisol', vida: 9, pacote: 'sol' },
      { id: 'buzzTropeiro', nome: 'Buzz o Tropeiro', vida: 9, pacote: 'sol' },
      { id: 'anaSalina', nome: 'Ana Salina', vida: 8, pacote: 'sol' },
      { id: 'docSundown', nome: 'Doc Sundown', vida: 8, pacote: 'sol' },
      { id: 'coyoteDan', nome: 'Coyote Dan', vida: 7, pacote: 'sol' },
      // Pacote Noite no Saloon
      { id: 'madameRubi', nome: 'Madame Rubi', vida: 8, pacote: 'saloon' },
      { id: 'docSussurro', nome: 'Doc Sussurro', vida: 8, pacote: 'saloon' },
      { id: 'samDoSaloon', nome: 'Sam do Saloon', vida: 9, pacote: 'saloon' },
      { id: 'corvoPreto', nome: 'Corvo Preto', vida: 7, pacote: 'saloon' },
      { id: 'juradoJake', nome: 'Jurado Jake', vida: 8, pacote: 'saloon' },
      { id: 'silentSue', nome: 'Silent Sue', vida: 9, pacote: 'saloon' },
      { id: 'delfinoDuplo', nome: 'Delfino Duplo', vida: 8, pacote: 'saloon' },
    ],

    // ---------- Expansões (opcionais, modulares) ----------
    PACOTES: ['trilhos', 'sol', 'saloon'],
    PAPEL_DO_PACOTE: { trilhos: 'barao', sol: 'cacador', saloon: 'agiota' },
    PAPEIS_SOLO: ['renegado', 'barao', 'cacador', 'agiota'], // vencem sozinhos (só jogam por si)
    // Papéis novos: 0 até 5 jogadores, 1 com 6-7, 2 com 8 (1º substitui Fora-da-lei, 2º substitui Renegado)
    MAX_PAPEIS_NOVOS: { 6: 1, 7: 1, 8: 2 },

    // Trilhos de Ferro: 6º dado
    FACES_TREM: ['locomotiva', 'locomotiva', 'blindagem', 'blindagem', 'pepita', 'descarrilamento'],
    PEPITAS_MAX: 6,
    PEPITAS_PARA_VIDA: 3,
    BARAO_PEPITAS_VITORIA: 6,
    BLINDAGEM_MAX: 1,

    // Sol a Pino
    FACES_EVENTO: ['ceuLimpo', 'ceuLimpo', 'tempestade', 'miragem', 'seca', 'calor'],
    CANTIS_INICIAIS: 1,
    CANTIS_MAX: 2,
    RODADA_TEMPESTADE_FINAL: 10,
    ELIMINACOES_CACADOR: 2,

    // Noite no Saloon
    MAX_DEVEDORES: 2, // por credor (Agiota e Sam do Saloon: 3)
    MAX_DIVIDAS: 2, // por devedor
    AGIOTA_DEVEDORES: 3,
    INTERROGATORIO_DISTANCIA: 2,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else root.BangConfig = CONFIG;
})(typeof self !== 'undefined' ? self : this);
