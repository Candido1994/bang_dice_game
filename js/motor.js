/* Motor de regras (sem DOM). Máquina de estados baseada em gerador:
 * o turno "pausa" (yield) sempre que precisa de uma decisão do jogador (this.pendente).
 * Referências "p. N" = página do PDF de regras original.
 * Suporta o jogo base e as 3 expansões opcionais: Trilhos de Ferro, Sol a Pino e Noite no Saloon. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const CFG = isNode ? require('./config.js') : root.BangConfig;
  const T = isNode ? require('./textos.js') : root.BangTextos;

  class ErroRegra extends Error {}
  const erro = (msg) => { throw new ErroRegra(msg); };

  function embaralhar(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* Distância entre dois jogadores contando só os vivos, pelo menor caminho (p. 1:
   * "não inclua jogadores eliminados em turnos anteriores").
   * Quando `assentos` é informado (Trilhos de Ferro), usa a ordem dos assentos. */
  function distancia(jogadores, idA, idB, assentos) {
    const ordem = assentos ? assentos.map((id) => jogadores[id]) : jogadores;
    const v = ordem.filter((j) => j.vivo);
    const a = v.findIndex((j) => j.id === idA);
    const b = v.findIndex((j) => j.id === idB);
    if (a < 0 || b < 0) return Infinity;
    const n = v.length;
    const k = (b - a + n) % n;
    return Math.min(k, n - k);
  }

  /* Distâncias que um dado de Tiro alcança. p. 1: Tiro 2 com 2 ou 3 vivos vale como Tiro 1.
   * p. 2: Rose Doolan alcança um lugar além; Calamity Janet usa 1 como 2 e vice-versa.
   * Sol a Pino: Tempestade de Areia (Tiro 2 -> Tiro 1), Miragem (Tiro 1 -> Tiro 2; Coyote Dan escolhe 1 ou 2). */
  function alcancesDoTiro(personagem, face, nVivos, evento = 'ceuLimpo') {
    const base = (efetiva) => {
      let e = efetiva;
      if (evento === 'tempestade' && e === 'tiro2') e = 'tiro1';
      else if (evento === 'miragem' && e === 'tiro1') {
        if (personagem === 'coyoteDan') return nVivos <= 3 ? [1] : [1, 2];
        e = 'tiro2';
      }
      if (e === 'tiro2' && nVivos <= 3) e = 'tiro1';
      if (personagem === 'roseDoolan') return e === 'tiro1' ? [1, 2] : [2, 3];
      return e === 'tiro1' ? [1] : [2];
    };
    if (personagem === 'calamityJanet') {
      return [...new Set([...base('tiro1'), ...base('tiro2')])].sort((a, b) => a - b);
    }
    return base(face);
  }

  const contar = (dados, face) => dados.filter((d) => !d.trem && d.face === face).length;

  function sortearPapeis(n, modo3, exp, rng) {
    if (modo3) return embaralhar(CFG.PAPEIS_3, rng);
    const lista = CFG.DISTRIBUICAO[n].slice();
    const maxNovos = CFG.MAX_PAPEIS_NOVOS[n] || 0;
    const disponiveis = CFG.PACOTES.filter((k) => exp[k]).map((k) => CFG.PAPEL_DO_PACOTE[k]);
    const escolhidos = embaralhar(disponiveis, rng).slice(0, maxNovos);
    if (escolhidos[0]) {
      const idx = lista.indexOf('foraDaLei');
      if (idx >= 0) lista[idx] = escolhidos[0];
    }
    if (escolhidos[1]) {
      const idx = lista.indexOf('renegado');
      if (idx >= 0) lista[idx] = escolhidos[1];
    }
    return embaralhar(lista, rng);
  }

  function sortearPersonagens(n, exp, rng) {
    const pool = CFG.PERSONAGENS.filter((c) => !c.pacote || exp[c.pacote]);
    const antiInfo = new Set(['madameRubi', 'delfinoDuplo', 'silentSue']);
    const emb = embaralhar(pool, rng);
    const escolhidos = [];
    let temAntiInfo = false;
    for (const c of emb) {
      if (antiInfo.has(c.id)) {
        if (temAntiInfo) continue;
        temAntiInfo = true;
      }
      escolhidos.push(c.id);
      if (escolhidos.length === n) break;
    }
    return escolhidos;
  }

  class Jogo {
    /* opts: { nomes, rng, papeis?, personagens?, expansoes? } */
    static criar(opts) {
      const nomes = opts.nomes;
      const n = nomes.length;
      if (n < CFG.MIN_JOGADORES || n > CFG.MAX_JOGADORES) erro(T.erros.numJogadores);
      const j = new Jogo();
      j.rng = opts.rng || Math.random;
      j.modo3 = n === 3;
      const e = opts.expansoes || {};
      j.exp = {
        trilhos: !!e.trilhos,
        sol: !!e.sol,
        saloon: !!e.saloon,
        mortosCalados: !!e.saloon && !!e.mortosCalados,
      };
      // p. 1 e p. 2: distribuição de papéis (+ papéis opcionais das expansões)
      const papeis = opts.papeis || sortearPapeis(n, j.modo3, j.exp, j.rng);
      const idsPers = opts.personagens || sortearPersonagens(n, j.exp, j.rng);
      j.jogadores = nomes.map((nome, i) => {
        const c = CFG.PERSONAGENS.find((x) => x.id === idsPers[i]);
        const vidaMax = c.vida + (papeis[i] === 'xerife' ? CFG.BONUS_XERIFE : 0); // p. 1
        return {
          id: i, nome, papel: papeis[i], personagem: c.id, vidaMax, vida: vidaMax, flechas: 0, vivo: true,
          papelVisivel: j.modo3 || papeis[i] === 'xerife', // p. 1: Xerife se revela; p. 2: 3 jogadores, papéis públicos
          ultimoAtacante: null,
          // Recursos das expansões
          blindagem: j.exp.trilhos && papeis[i] === 'xerife' ? 1 : 0,
          pepitas: 0,
          cantis: j.exp.sol ? (c.id === 'dustyRhodes' ? 2 : CFG.CANTIS_INICIAIS) : 0,
          informantes: j.exp.saloon && !j.modo3 && papeis[i] !== 'xerife' ? (c.id === 'corvoPreto' ? 2 : 1) : 0,
          favoresDevidos: [],
          delfinoUsou: false,
          alvoCacador: null,
          eliminacoesCacador: 0,
        };
      });
      // Ordem dos assentos (pode mudar em Trilhos de Ferro; ordem de turnos continua 0..n-1)
      j.assentos = j.jogadores.map((p) => p.id);
      // Alvo secreto inicial do Caçador de Recompensas (nunca o Xerife)
      for (const p of j.jogadores) {
        if (p.papel === 'cacador') {
          const alvos = j.jogadores.filter((x) => x.id !== p.id && x.papel !== 'xerife');
          p.alvoCacador = alvos.length ? alvos[Math.floor(j.rng() * alvos.length)].id : null;
        }
      }
      j.pilhaFlechas = CFG.TOTAL_FLECHAS;
      j.log = [];
      j.vencedor = null;
      j.turno = 0;
      j.rodada = 0;
      j._jaJogouNaRodada = new Set();
      j.eventoRodada = 'ceuLimpo';
      j.eventoAtivo = 'ceuLimpo';
      j.pendente = null;
      // p. 1: o Xerife começa; p. 2 (3 jogadores): o Delegado começa
      j.atual = j.jogadores.findIndex((p) => p.papel === (j.modo3 ? 'delegado' : 'xerife'));
      if (j.atual < 0) j.atual = 0;
      j._log(T.log.jogoIniciado(j.jogadores[j.atual].nome));
      j._novoTurno();
      return j;
    }

    get jogadorAtual() { return this.jogadores[this.atual]; }
    vivos() { return this.jogadores.filter((p) => p.vivo); }
    distancia(a, b) { return distancia(this.jogadores, a, b, this.assentos); }
    _log(msg) { this.log.push(msg); }
    _nomeFace(f) { return (T.faces[f] || T.facesTrem[f]).nome; }
    _limiteDinamite() { return this.eventoAtivo === 'calor' ? 2 : 3; }
    devedoresDe(credorId) { return this.vivos().filter((j) => j.favoresDevidos.includes(credorId)); }
    _maxDevedores(p) { return (p.papel === 'agiota' || p.personagem === 'samDoSaloon') ? 3 : CFG.MAX_DEVEDORES; }

    // ---------- rodadas (Sol a Pino) ----------
    _inicioRodada() {
      this.rodada++;
      this._jaJogouNaRodada.clear();
      if (!this.exp.sol) return;
      this.eventoRodada = CFG.FACES_EVENTO[Math.floor(this.rng() * CFG.FACES_EVENTO.length)];
      this._log(T.log.evento(this.rodada, T.eventos[this.eventoRodada].nome));
      if (this.rodada >= CFG.RODADA_TEMPESTADE_FINAL) {
        this._log(T.log.tempestadeFinal);
        for (const j of this.vivos()) {
          if (j.personagem === 'docSundown' && this.rodada === CFG.RODADA_TEMPESTADE_FINAL) {
            this._log(T.log.docAdia(j.nome));
          } else if (j.vida > 1) {
            j.vida -= 1;
          }
        }
      }
    }

    // ---------- ciclo de turnos ----------
    _novoTurno() {
      if (this.rodada === 0 || this._jaJogouNaRodada.has(this.atual)) {
        this._inicioRodada();
      }
      this._jaJogouNaRodada.add(this.atual);
      this.turno++;
      const totalDados = CFG.NUM_DADOS + (this.exp.trilhos ? 1 : 0);
      this.dados = Array.from({ length: totalDados }, (_, i) => ({
        face: null, travado: false, usado: false, resolvido: false, trem: this.exp.trilhos && i === CFG.NUM_DADOS,
      }));
      this.rolagens = 0;
      // p. 2: Lucky Duke tem uma re-rolagem extra
      this.maxRolagens = CFG.ROLAGENS_BASE + (this.jogadorAtual.personagem === 'luckyDuke' ? 1 : 0);
      this.bloqueado = false; // p. 1: 3+ dinamites (ou 2+ no Calor) impedem novas rolagens
      this.slabUsou = false;
      this.tomUsou = false;
      this.padreUsou = false;
      this.eventoAtivo = this.exp.sol ? this.eventoRodada : 'ceuLimpo';
      this.fase = 'inicio';
      this._gen = this._turno();
      this._avancar();
    }

    _avancar(val) {
      const r = this._gen.next(val);
      if (r.done) {
        this.pendente = null;
        this._fimDoTurno();
      } else {
        this.pendente = r.value;
      }
    }

    _fimDoTurno() {
      if (this.vencedor) { this.fase = 'fim'; return; }
      let i = this.atual;
      do { i = (i + 1) % this.jogadores.length; } while (!this.jogadores[i].vivo); // p. 1: sentido horário, só vivos
      this.atual = i;
      this._novoTurno();
    }

    _parar() { return !!this.vencedor || !this.jogadorAtual.vivo; }

    *_turno() {
      const p = this.jogadorAtual;
      this._log(T.log.inicioTurno(p.nome));

      // Trilhos de Ferro — automáticos de início de turno
      if (this.exp.trilhos) {
        if (p.papel === 'barao') this._ganharPepitas(p, 1);
        if (p.personagem === 'eliForja' && p.blindagem === 0) this._ganharBlindagem(p, 1);
      }

      // Sol a Pino — lidar com evento da rodada
      if (this.exp.sol && this.eventoRodada !== 'ceuLimpo') {
        const opcoes = ['nada'];
        if (p.cantis > 0) opcoes.push('cantil');
        if (p.personagem === 'missMiragem') opcoes.push('trocar');
        if (opcoes.length > 1) {
          const esc = yield { tipo: 'evento', evento: this.eventoRodada, opcoes };
          if (esc === 'cantil') {
            p.cantis--;
            this.eventoAtivo = 'ceuLimpo';
            this._log(T.log.eventoIgnorado(p.nome, T.log.eventoCantil));
          } else if (esc === 'trocar') {
            this.eventoAtivo = 'ceuLimpo';
            this._log(T.log.eventoIgnorado(p.nome, T.log.eventoTrocou));
          }
        }
      }

      // p. 2: Sid Ketchum, no início do turno
      if (p.personagem === 'sidKetchum') {
        const id = yield { tipo: 'sid', opcoes: this.vivos().map((j) => j.id) };
        const alvo = this.jogadores[id];
        const g = this._curar(alvo, 1);
        this._log(T.log.sidCura(p.nome, alvo.nome, g));
      }

      // Sol a Pino — Tia Marisol
      if (p.personagem === 'tiaMarisol') {
        const id = yield { tipo: 'marisol', opcoes: this.vivos().map((j) => j.id) };
        const alvo = this.jogadores[id];
        this._ganharCantil(alvo, 1);
        this._log(T.log.marisol(p.nome, alvo.nome));
      }

      // Trilhos de Ferro — gastar 3 Pepitas para ganhar 1 vida
      if (this.exp.trilhos && p.pepitas >= CFG.PEPITAS_PARA_VIDA && p.vida < p.vidaMax) {
        const usar = yield { tipo: 'pepitas' };
        if (usar) {
          p.pepitas -= CFG.PEPITAS_PARA_VIDA;
          this._curar(p, 1);
          this._log(T.log.pepitasCura(p.nome));
        }
      }

      // Noite no Saloon — quitar Favor, cobrar Favor, Interrogatório
      if (this.exp.saloon) {
        yield* this._inicioSaloon(p);
      }

      this.fase = 'rolando';
      yield { tipo: 'rolando' };
      if (this._parar()) { this._log(T.log.turnoEncerrado(p.nome)); return; }
      yield* this._resolver();
      if (this._parar()) return;

      // Sol a Pino — Ana Salina no fim do turno
      if (p.personagem === 'anaSalina' && p.cantis > 0 && p.vida < p.vidaMax) {
        const usar = yield { tipo: 'ana' };
        if (usar) {
          p.cantis--;
          this._curar(p, 1);
          this._log(T.log.anaCura(p.nome));
        }
      }

      // Checagem de vitória de fim de turno (Barão da Ferrovia / Agiota)
      this._checarVitoriaFimTurno(p);
      if (this._parar()) return;

      this.fase = 'fimTurno';
      yield { tipo: 'fimTurno' };
      this._log(T.log.passouVez(p.nome));
    }

    *_inicioSaloon(p) {
      // Quitar Favor (custa 1 vida, nunca elimina)
      const credores = p.favoresDevidos.filter((id) => this.jogadores[id].vivo);
      if (credores.length > 0 && p.vida > 1) {
        const cid = yield { tipo: 'quitar', opcoes: credores };
        if (cid !== null) {
          p.vida -= 1;
          p.favoresDevidos = p.favoresDevidos.filter((x) => x !== cid);
          this._log(T.log.quitou(p.nome, this.jogadores[cid].nome));
        }
      }

      // Cobrar Favor (1 vez por turno; não pode eliminar o devedor)
      const devedores = this.devedoresDe(p.id).filter((d) => (
        p.personagem === 'samDoSaloon'
        || d.vida > 1
        || (d.personagem === 'juradoJake' && d.flechas > 0)
      ));
      if (devedores.length > 0) {
        const did = yield { tipo: 'cobrar', opcoes: devedores.map((d) => d.id) };
        if (did !== null) {
          const dev = this.jogadores[did];
          dev.favoresDevidos = dev.favoresDevidos.filter((x) => x !== p.id);
          const g = this._curar(p, p.personagem === 'docSussurro' ? 2 : 1);
          this._log(T.log.cobrou(p.nome, dev.nome, g));
          if (p.personagem === 'samDoSaloon') {
            this._log(T.log.cobrouSemCusto(dev.nome));
          } else if (dev.personagem === 'juradoJake' && dev.flechas > 0) {
            dev.flechas--;
            this.pilhaFlechas++;
            this._log(T.log.cobrouFlecha(dev.nome));
          } else {
            dev.vida -= 1;
            this._log(T.log.cobrouVida(dev.nome));
          }
        }
      }

      // Interrogatório (não em 3 jogadores, pois papéis já são públicos)
      if (!this.modo3 && p.informantes > 0) {
        const alvos = this.vivos().filter((j) => {
          if (j.id === p.id || j.papelVisivel) return false;
          if (this.distancia(p.id, j.id) > CFG.INTERROGATORIO_DISTANCIA) return false;
          const custo = p.personagem === 'corvoPreto' ? 0 : (j.personagem === 'madameRubi' ? 2 : 1);
          return p.vida > custo;
        });
        if (alvos.length > 0) {
          const aid = yield { tipo: 'interrogar', opcoes: alvos.map((j) => j.id) };
          if (aid !== null) {
            const alvo = this.jogadores[aid];
            const custo = p.personagem === 'corvoPreto' ? 0 : (alvo.personagem === 'madameRubi' ? 2 : 1);
            p.informantes--;
            p.vida -= custo;
            this._log(T.log.interrogou(p.nome, alvo.nome));
            if (alvo.personagem === 'delfinoDuplo' && !alvo.delfinoUsou) {
              alvo.delfinoUsou = true;
              this._log(T.log.interrogCancelado(alvo.nome));
            } else {
              yield { tipo: 'ver', alvo: alvo.id, papel: alvo.papel };
            }
          }
        }
      }
    }

    // ---------- rolagem ----------
    dadoFixo(i) {
      // p. 1: Dinamite não pode ser rolada de novo. p. 2: Black Jack pode (se não atingiu o limite).
      const d = this.dados[i];
      if (!d || d.trem || d.face !== 'dinamite') return false;
      return !(this.jogadorAtual.personagem === 'blackJack' && contar(this.dados, 'dinamite') < this._limiteDinamite());
    }

    rolar() {
      return this._acao(() => {
        if (!this.pendente || this.pendente.tipo !== 'rolando') erro(T.erros.foraDeFase);
        if (this.rolagens >= this.maxRolagens) erro(T.erros.semRolagens);
        if (this.bloqueado) erro(T.erros.dinamiteBloqueia);
        const idx = [];
        this.dados.forEach((d, i) => {
          if (this.rolagens === 0 || (!d.travado && !this.dadoFixo(i))) idx.push(i);
        });
        if (!idx.length) erro(T.erros.nenhumDado);
        const p = this.jogadorAtual;
        idx.forEach((i) => {
          const d = this.dados[i];
          const faces = d.trem ? CFG.FACES_TREM : CFG.FACES;
          d.face = faces[Math.floor(this.rng() * faces.length)];
          d.resolvido = false;
          d.usado = false;
        });
        const nomes = idx.map((i) => this._nomeFace(this.dados[i].face));
        this._log(this.rolagens === 0 ? T.log.rolou(p.nome, nomes) : T.log.rolouDeNovo(p.nome, nomes));
        this.rolagens++;
        // p. 1: 3+ Dinamites (ou 2+ no Calor Escaldante) impedem novas rolagens
        if (contar(this.dados, 'dinamite') >= this._limiteDinamite()) this.bloqueado = true;
        // p. 1: Flechas são resolvidas imediatamente ao serem roladas
        for (const i of idx) {
          if (this._parar()) break;
          if (!this.dados[i].trem && this.dados[i].face === 'flecha') {
            this.dados[i].resolvido = true;
            this._pegarFlecha(p);
          }
        }
        if (this._parar()) this._avancar(); // eliminado pelos Índios: turno acaba
      });
    }

    // Trilhos de Ferro — Tom Telegrafista: 1x por turno re-rola só o Dado do Trem sem gastar rolagem
    rolarTrem() {
      return this._acao(() => {
        const p = this.jogadorAtual;
        if (!this.pendente || this.pendente.tipo !== 'rolando' || !this.exp.trilhos
          || p.personagem !== 'tomTelegrafista' || this.rolagens === 0 || this.bloqueado || this.tomUsou) {
          erro(T.erros.tremIndisponivel);
        }
        const dt = this.dados.find((d) => d.trem);
        dt.face = CFG.FACES_TREM[Math.floor(this.rng() * CFG.FACES_TREM.length)];
        dt.travado = false;
        dt.usado = false;
        this.tomUsou = true;
        this._log(T.log.tomRerola(p.nome));
      });
    }

    alternarTrava(i) {
      return this._acao(() => {
        if (!this.pendente || this.pendente.tipo !== 'rolando') erro(T.erros.foraDeFase);
        if (this.rolagens === 0) erro(T.erros.rolarPrimeiro);
        if (this.dadoFixo(i)) erro(T.erros.dinamiteTrava);
        this.dados[i].travado = !this.dados[i].travado;
      });
    }

    finalizarRolagem() {
      return this._acao(() => {
        if (!this.pendente || this.pendente.tipo !== 'rolando') erro(T.erros.foraDeFase);
        if (this.rolagens === 0) erro(T.erros.rolarPrimeiro);
        this._avancar();
      });
    }

    passarVez() {
      return this._acao(() => {
        if (!this.pendente || this.pendente.tipo !== 'fimTurno') erro(T.erros.foraDeFase);
        this._avancar();
      });
    }

    // ---------- respostas a decisões ----------
    responder(v) {
      return this._acao(() => {
        const pd = this.pendente;
        if (!pd || pd.tipo === 'rolando' || pd.tipo === 'fimTurno') erro(T.erros.foraDeFase);
        switch (pd.tipo) {
          case 'sid':
          case 'cerveja':
          case 'marisol':
          case 'locomotiva':
            if (!pd.opcoes.includes(v)) erro(T.erros.alvoInvalido);
            break;
          case 'buzz':
          case 'quitar':
          case 'cobrar':
          case 'interrogar':
            if (v !== null && !pd.opcoes.includes(v)) erro(T.erros.alvoInvalido);
            break;
          case 'pepitas':
          case 'ana':
            if (typeof v !== 'boolean') erro(T.erros.selecaoInvalida);
            break;
          case 'evento':
            if (!pd.opcoes.includes(v)) erro(T.erros.selecaoInvalida);
            break;
          case 'descarrilar':
            if (!Array.isArray(v) || v.length !== 2 || v[0] === v[1]
              || !pd.opcoes.includes(v[0]) || !pd.opcoes.includes(v[1])) {
              erro(T.erros.selecaoInvalida);
            }
            break;
          case 'ver':
            break; // qualquer confirmação fecha a tela privada
          case 'tiro':
            if (!v || !pd.opcoes.some((o) => o.id === v.alvo)) erro(T.erros.alvoInvalido);
            if (v.dobrar && !pd.podeDobrar) erro(T.erros.dobrarInvalido);
            break;
          case 'bart':
          case 'pedro':
            if (!Number.isInteger(v) || v < 0 || v > pd.max) erro(T.erros.quantidadeInvalida);
            break;
          case 'kit': {
            if (!Array.isArray(v) || v.length > pd.max) erro(T.erros.kitInvalido);
            const cont = {};
            v.forEach((id) => { cont[id] = (cont[id] || 0) + 1; });
            for (const id of Object.keys(cont)) {
              const o = pd.opcoes.find((x) => x.id === Number(id));
              if (!o || cont[id] > o.flechas) erro(T.erros.kitInvalido);
            }
            break;
          }
          default: erro(T.erros.foraDeFase);
        }
        this._avancar(v);
      });
    }

    _acao(fn) {
      try { fn(); return { ok: true }; } catch (e) {
        if (e instanceof ErroRegra) return { ok: false, erro: e.message };
        throw e;
      }
    }

    // ---------- resolução dos dados (p. 1: ordem fixa) ----------
    *_resolver() {
      this.fase = 'resolucao';
      const p = this.jogadorAtual;
      const dados = this.dados;

      // 1. Flechas: já resolvidas ao rolar.
      // 2. Dinamite (p. 1): 3+ (ou 2+ no Calor Escaldante) = perde 1 vida; demais dados resolvem normalmente, salvo eliminação.
      if (contar(dados, 'dinamite') >= this._limiteDinamite()) {
        this._log(T.log.dinamite3(p.nome));
        dados.forEach((d) => { if (!d.trem && d.face === 'dinamite') d.usado = true; });
        yield* this._dano([{ alvo: p, qtd: 1, origem: null, tipo: 'dinamite' }]);
        if (this._parar()) return;
      }

      // 2.5. Dado do Trem (Trilhos de Ferro): resolve depois da Dinamite e antes dos Tiros
      if (this.exp.trilhos) {
        yield* this._resolverTrem(p);
      }

      // 3. Tiros 1 e 2 (p. 1): primeiro atribuídos, depois resolvidos ao mesmo tempo.
      const acertos = new Map(); // id alvo -> qtd
      const nVivos = this.vivos().length;
      let ordem = 0;
      for (let i = 0; i < dados.length; i++) {
        const d = dados[i];
        if (d.trem || (d.face !== 'tiro1' && d.face !== 'tiro2')) continue;
        ordem++;
        const alc = alcancesDoTiro(p.personagem, d.face, nVivos, this.eventoAtivo);
        const opcoes = this.vivos()
          .map((j) => ({ id: j.id, dist: this.distancia(p.id, j.id) }))
          .filter((o) => o.id !== p.id && alc.includes(o.dist));
        if (!opcoes.length) { d.usado = true; continue; }
        const livres = dados.filter((x) => !x.trem && x.face === 'cerveja' && !x.usado).length;
        const podeDobrar = p.personagem === 'slabTheKiller' && !this.slabUsou && livres > 0; // p. 2
        d.usado = true;
        const r = yield { tipo: 'tiro', dado: i, ordem, face: d.face, opcoes, podeDobrar };
        let qtd = 1;
        if (r.dobrar) {
          qtd = 2;
          this.slabUsou = true;
          dados.find((x) => !x.trem && x.face === 'cerveja' && !x.usado).usado = true;
          this._log(T.log.slabDobrou(p.nome));
        }
        acertos.set(r.alvo, (acertos.get(r.alvo) || 0) + qtd);
      }
      if (acertos.size) {
        const eventos = [...acertos].map(([id, qtd]) => ({ alvo: this.jogadores[id], qtd, origem: p, tipo: 'tiro' }));
        yield* this._dano(eventos);
        if (this._parar()) return;
      }

      // 4. Cerveja (p. 1; Jesse Jones p. 2: limite de 4 vidas avaliado no início da etapa)
      const jesseBonus = p.personagem === 'jesseJones' && p.vida <= 4;
      for (let i = 0; i < dados.length; i++) {
        const d = dados[i];
        if (d.trem || d.face !== 'cerveja' || d.usado) continue;
        // Sol a Pino — Seca: Cerveja não pode ser usada em si mesmo
        const opcoes = this.vivos()
          .filter((j) => !(this.eventoAtivo === 'seca' && j.id === p.id))
          .map((j) => j.id);
        if (!opcoes.length) { d.usado = true; continue; }
        const id = yield { tipo: 'cerveja', dado: i, opcoes };
        const alvo = this.jogadores[id];
        d.usado = true;
        const ganho = this._curar(alvo, jesseBonus && alvo === p ? 2 : 1);
        this._log(ganho > 0 ? T.log.cerveja(p.nome, alvo.nome, ganho) : T.log.cervejaDesperdicada(p.nome, alvo.nome));
        if (alvo !== p) {
          // Padre Ignacio (Trilhos): 1x por turno ao curar outro jogador com Cerveja
          if (this.exp.trilhos && p.personagem === 'padreIgnacio' && !this.padreUsou && ganho > 0) {
            this.padreUsou = true;
            this._ganharPepitas(p, 1);
          }
          // Sol a Pino: ganha 1 Cantil ao usar Cerveja em outro jogador
          if (this.exp.sol) this._ganharCantil(p, 1);
          // Noite no Saloon: cria Favor
          if (this.exp.saloon && !alvo.favoresDevidos.includes(p.id)
            && alvo.favoresDevidos.length < CFG.MAX_DIVIDAS
            && this.devedoresDe(p.id).length < this._maxDevedores(p)) {
            alvo.favoresDevidos.push(p.id);
            this._log(T.log.favorCriado(p.nome, alvo.nome));
          }
        }
      }

      // 5. Gatling (p. 1; Willy the Kid e Kit Carlson p. 2; Paul Regret p. 2)
      const g = contar(dados, 'gatling');
      if (g > 0) {
        dados.forEach((d) => { if (!d.trem && d.face === 'gatling') d.usado = true; });
        if (p.personagem === 'kitCarlson') {
          const opcoes = this.vivos().filter((j) => j.flechas > 0).map((j) => ({ id: j.id, flechas: j.flechas }));
          if (opcoes.length) {
            const escolha = yield { tipo: 'kit', max: g, opcoes };
            this._kitDescartar(p, escolha);
          }
        }
        const necessarias = p.personagem === 'willyTheKid' ? 2 : 3;
        if (g >= necessarias) { // uma única ativação por turno (p. 2, Willy)
          this._log(T.log.gatling(p.nome));
          this.pilhaFlechas += p.flechas;
          p.flechas = 0;
          this._log(T.log.descartouFlechas(p.nome));
          const eventos = [];
          for (const o of this.vivos()) {
            if (o === p) continue;
            if (o.personagem === 'paulRegret') { this._log(T.log.gatlingImune(o.nome)); continue; }
            eventos.push({ alvo: o, qtd: 1, origem: p, tipo: 'gatling' });
          }
          yield* this._dano(eventos);
          if (this._parar()) return;
        } else {
          this._log(T.log.gatlingNaoAtivou(p.nome, g));
        }
      }

      // Sol a Pino — Buzz o Tropeiro: pode passar 1 flecha sua a um vizinho a distância 1
      if (p.personagem === 'buzzTropeiro' && p.vivo && p.flechas > 0) {
        const viz = this.vivos().filter((j) => j.id !== p.id && this.distancia(p.id, j.id) === 1).map((j) => j.id);
        if (viz.length) {
          const alvoId = yield { tipo: 'buzz', opcoes: viz };
          if (alvoId !== null) {
            p.flechas--;
            this.jogadores[alvoId].flechas++;
            this._log(T.log.buzzDa(p.nome, this.jogadores[alvoId].nome));
          }
        }
      }

      // Suzy Lafayette (p. 2): só ao final do turno
      if (p.personagem === 'suzyLafayette' && p.vivo && !dados.some((d) => !d.trem && (d.face === 'tiro1' || d.face === 'tiro2'))) {
        const ganho = this._curar(p, 2);
        this._log(T.log.suzy(p.nome, ganho));
      }
    }

    *_resolverTrem(p) {
      const idx = this.dados.findIndex((d) => d.trem);
      if (idx < 0 || !this.dados[idx].face) return;
      const dt = this.dados[idx];
      dt.usado = true;
      let face = dt.face;
      if (this.modo3 && (face === 'locomotiva' || face === 'descarrilamento')) face = 'blindagem';

      if (face === 'blindagem') {
        this._ganharBlindagem(p, 1);
      } else if (face === 'pepita') {
        this._ganharPepitas(p, 1);
      } else if (face === 'locomotiva') {
        const maxDist = p.personagem === 'caseyJones' ? 2 : 1;
        const opcoes = this.vivos()
          .filter((j) => j.id !== p.id && j.papel !== 'xerife' && this.distancia(p.id, j.id) <= maxDist)
          .map((j) => j.id);
        if (opcoes.length) {
          const alvoId = yield { tipo: 'locomotiva', dado: idx, opcoes };
          this._trocarAssentos(p.id, alvoId);
          this._log(T.log.locomotiva(p.nome, this.jogadores[alvoId].nome));
        } else {
          this._log(T.log.semOpcaoTrem(p.nome));
        }
      } else if (face === 'descarrilamento') {
        const candidatos = this.vivos()
          .filter((j) => j.papel !== 'xerife' && (p.personagem === 'blackMesaKid' || j.id !== p.id))
          .map((j) => j.id);
        if (candidatos.length >= 2) {
          const [a, b] = yield { tipo: 'descarrilar', dado: idx, opcoes: candidatos };
          this._trocarAssentos(a, b);
          this._log(T.log.descarrilamento(p.nome, this.jogadores[a].nome, this.jogadores[b].nome));
        } else {
          this._log(T.log.semOpcaoTrem(p.nome));
        }
      }
    }

    _trocarAssentos(idA, idB) {
      const ia = this.assentos.indexOf(idA);
      const ib = this.assentos.indexOf(idB);
      if (ia >= 0 && ib >= 0) [this.assentos[ia], this.assentos[ib]] = [this.assentos[ib], this.assentos[ia]];
    }

    _ganharBlindagem(p, qtd) {
      const max = p.personagem === 'rositaBlindada' ? 2 : CFG.BLINDAGEM_MAX;
      const g = Math.max(0, Math.min(qtd, max - p.blindagem));
      p.blindagem += g;
      this._log(g > 0 ? T.log.blindagemGanha(p.nome) : T.log.blindagemCheia(p.nome));
      return g;
    }

    _ganharPepitas(p, qtd) {
      const mult = p.personagem === 'clementineTrilhos' ? 2 : 1;
      const g = Math.max(0, Math.min(qtd * mult, CFG.PEPITAS_MAX - p.pepitas));
      p.pepitas += g;
      if (g > 0) this._log(T.log.pepitas(p.nome, g));
      return g;
    }

    _ganharCantil(p, qtd) {
      const max = p.personagem === 'dustyRhodes' ? 3 : CFG.CANTIS_MAX;
      const g = Math.max(0, Math.min(qtd, max - p.cantis));
      p.cantis += g;
      if (g > 0) this._log(T.log.cantil(p.nome));
      return g;
    }

    _kitDescartar(p, ids) {
      const cont = {};
      ids.forEach((id) => { cont[id] = (cont[id] || 0) + 1; });
      for (const id of Object.keys(cont)) {
        const alvo = this.jogadores[Number(id)];
        alvo.flechas -= cont[id];
        this.pilhaFlechas += cont[id];
        this._log(T.log.kitDescartou(p.nome, alvo.nome, cont[id]));
      }
    }

    _curar(alvo, qtd) {
      // p. 1: nunca mais vida do que no início do jogo
      const g = Math.max(0, Math.min(qtd, alvo.vidaMax - alvo.vida));
      alvo.vida += g;
      return g;
    }

    // ---------- flechas e índios ----------
    _pegarFlecha(p) {
      this.pilhaFlechas--;
      p.flechas++;
      this._log(T.log.pegouFlecha(p.nome, this.pilhaFlechas));
      if (this.pilhaFlechas === 0) this._indios(); // p. 1: pegou a última, os Índios atacam
    }

    _indios() {
      this._log(T.log.ataqueIndios);
      for (const j of this.vivos()) {
        let q = j.flechas;
        if (j.personagem === 'jourdonnais') q = Math.min(q, 1); // p. 2
        if (q > 0) {
          j.vida -= q;
          j.ultimoAtacante = null;
          this._log(T.log.perdeuIndios(j.nome, q));
        }
      }
      // p. 1: após o ataque todos descartam as flechas
      for (const j of this.jogadores) { this.pilhaFlechas += j.flechas; j.flechas = 0; }
      this._log(T.log.fimIndios);
      this._eliminar();
    }

    /* Aplica dano simultâneo. eventos: [{alvo, qtd, origem, tipo}] com tipo tiro|gatling|dinamite */
    *_dano(eventos) {
      eventos = eventos.filter((e) => e.alvo.vivo && e.qtd > 0);
      // Trilhos de Ferro: Blindagem absorve dano de Tiro/Gatling antes do Bart Cassidy (Rattlesnake Joe ignora em Tiros)
      if (this.exp.trilhos) {
        for (const e of eventos) {
          if ((e.tipo === 'tiro' || e.tipo === 'gatling') && e.alvo.blindagem > 0 && e.qtd > 0) {
            if (e.tipo === 'tiro' && e.origem && e.origem.personagem === 'rattlesnakeJoe') continue;
            const abs = Math.min(e.alvo.blindagem, e.qtd);
            e.alvo.blindagem -= abs;
            e.qtd -= abs;
            this._log(T.log.blindagemAbsorveu(e.alvo.nome, abs));
          }
        }
      }
      // p. 2: Bart Cassidy troca vida por flecha (não vale p/ Índios/Dinamite; nunca a última flecha)
      for (const e of eventos) {
        if (e.qtd > 0 && e.alvo.personagem === 'bartCassidy' && (e.tipo === 'tiro' || e.tipo === 'gatling')) {
          const max = Math.min(e.qtd, this.pilhaFlechas - 1);
          if (max > 0) {
            const n = yield { tipo: 'bart', jogador: e.alvo.id, max, qtd: e.qtd };
            if (n > 0) {
              this.pilhaFlechas -= n; e.alvo.flechas += n; e.qtd -= n;
              this._log(T.log.bartPegou(e.alvo.nome, n));
            }
          }
        }
      }
      for (const e of eventos) {
        if (e.qtd <= 0) continue;
        e.alvo.vida -= e.qtd;
        e.alvo.ultimoAtacante = e.origem ? e.origem.id : null;
        if (e.tipo === 'tiro') this._log(T.log.acertou(e.origem.nome, e.alvo.nome, e.qtd));
        else if (e.tipo === 'gatling') this._log(T.log.perdeuGatling(e.alvo.nome));
        else this._log(T.log.perdeuDinamite(e.alvo.nome));
        // Noite no Saloon: traição cancela Favor se devedor ferir credor
        if (this.exp.saloon && e.origem && (e.tipo === 'tiro' || e.tipo === 'gatling')
          && e.origem.favoresDevidos.includes(e.alvo.id)) {
          e.origem.favoresDevidos = e.origem.favoresDevidos.filter((x) => x !== e.alvo.id);
          this._log(T.log.traicao(e.origem.nome, e.alvo.nome));
        }
      }
      this._eliminar();
      // Trilhos de Ferro: quem fere o Barão com Tiro rouba 1 Pepita (se ele sobreviveu; se morreu, o Saque já levou tudo)
      if (this.exp.trilhos) {
        for (const e of eventos) {
          if (this.vencedor) break;
          if (e.alvo.vivo && e.alvo.papel === 'barao' && e.tipo === 'tiro' && e.qtd > 0
            && e.origem && e.origem !== e.alvo && e.origem.vivo && e.alvo.pepitas > 0) {
            e.alvo.pepitas -= 1;
            this._ganharPepitas(e.origem, 1);
            this._log(T.log.baraoRoubado(e.origem.nome, e.alvo.nome));
          }
        }
      }
      // p. 2: Pedro Ramirez descarta uma flecha por vida perdida (ainda perde a vida)
      for (const e of eventos) {
        if (e.alvo.personagem === 'pedroRamirez' && e.qtd > 0 && e.alvo.vivo && e.alvo.flechas > 0) {
          const max = Math.min(e.qtd, e.alvo.flechas);
          const n = yield { tipo: 'pedro', jogador: e.alvo.id, max };
          if (n > 0) {
            e.alvo.flechas -= n; this.pilhaFlechas += n;
            this._log(T.log.pedroDescartou(e.alvo.nome, n));
          }
        }
      }
      // p. 2: El Gringo (vale só para tiros e Gatling)
      for (const e of eventos) {
        if (this.vencedor) break;
        if (e.alvo.personagem === 'elGringo' && e.qtd > 0 && e.origem && e.origem !== e.alvo
          && e.origem.vivo && (e.tipo === 'tiro' || e.tipo === 'gatling')) {
          this._log(T.log.gringoFlecha(e.alvo.nome, e.origem.nome));
          this._pegarFlecha(e.origem);
        }
      }
    }

    // ---------- eliminação e vitória ----------
    _proximoAlvoCacador(cacador, idAlvoMorto) {
      const n = this.assentos.length;
      const inicio = this.assentos.indexOf(idAlvoMorto);
      for (let k = 1; k < n; k++) {
        const cand = this.jogadores[this.assentos[(inicio + k) % n]];
        if (cand.vivo && cand.id !== cacador.id && cand.papel !== 'xerife') return cand.id;
      }
      return null;
    }

    _eliminar() {
      const mortos = this.jogadores.filter((j) => j.vivo && j.vida <= 0);
      if (!mortos.length) return;
      for (const m of mortos) {
        m.vivo = false; m.vida = 0;
        this.pilhaFlechas += m.flechas; m.flechas = 0; // p. 1: descarta as flechas
        // Trilhos de Ferro: Saque de Pepitas
        if (this.exp.trilhos && m.pepitas > 0) {
          const qtd = m.pepitas;
          m.pepitas = 0;
          if (m.ultimoAtacante !== null && this.jogadores[m.ultimoAtacante].vivo) {
            const at = this.jogadores[m.ultimoAtacante];
            this._log(T.log.saque(at.nome, m.nome, qtd));
            this._ganharPepitas(at, qtd);
          }
        }
        // Noite no Saloon: limpa Favores ligados ao eliminado
        if (this.exp.saloon) {
          m.favoresDevidos = [];
          for (const j of this.jogadores) j.favoresDevidos = j.favoresDevidos.filter((x) => x !== m.id);
        }
        const revelar = !this.exp.mortosCalados && m.personagem !== 'silentSue';
        if (revelar) {
          m.papelVisivel = true; // p. 1: revela o papel
          this._log(T.log.eliminado(m.nome, T.papeis[m.papel].nome));
        } else {
          this._log(T.log.eliminadoOculto(m.nome));
        }
      }
      // Sol a Pino: Caçador de Recompensas verifica se seu alvo caiu
      for (const c of this.vivos()) {
        if (c.papel === 'cacador' && c.alvoCacador !== null) {
          const alvo = mortos.find((m) => m.id === c.alvoCacador);
          if (alvo) {
            if (alvo.ultimoAtacante === c.id) c.eliminacoesCacador++;
            c.alvoCacador = c.eliminacoesCacador < CFG.ELIMINACOES_CACADOR
              ? this._proximoAlvoCacador(c, alvo.id) : null;
          }
        }
      }
      // p. 2: Vulture Sam (não ativa se foi eliminado junto: ele já estaria em "mortos")
      const sam = this.vivos().find((j) => j.personagem === 'vultureSam');
      if (sam) {
        const g = this._curar(sam, 2 * mortos.length);
        this._log(T.log.vulture(sam.nome, g));
      }
      this._checarVitoria();
    }

    _checarVitoriaFimTurno(p) {
      if (this.vencedor || !p.vivo) return;
      if (p.papel === 'barao' && p.pepitas >= CFG.BARAO_PEPITAS_VITORIA) {
        this._declararVitoria({ equipe: 'barao', ids: [p.id] });
      } else if (p.papel === 'agiota') {
        const req = this.jogadores.length <= 5 ? 2 : CFG.AGIOTA_DEVEDORES;
        if (this.devedoresDe(p.id).length >= req) {
          this._declararVitoria({ equipe: 'agiota', ids: [p.id] });
        }
      }
    }

    _checarVitoria() {
      if (this.vencedor) return;
      const vivos = this.vivos();
      let v = null;
      // Caçador de Recompensas: vence imediatamente ao eliminar seu 2º alvo pessoalmente
      const cac = vivos.find((j) => j.papel === 'cacador' && j.eliminacoesCacador >= CFG.ELIMINACOES_CACADOR);
      if (cac) v = { equipe: 'cacador', ids: [cac.id] };
      else if (this.modo3) {
        // p. 2: vence quem eliminar pessoalmente o seu alvo; senão, o último em pé
        for (const h of vivos) {
          const alvo = this.jogadores.find((x) => x.papel === CFG.ALVO_3[h.papel]);
          if (!alvo.vivo && alvo.ultimoAtacante === h.id) { v = { equipe: h.papel, ids: [h.id] }; break; }
        }
        if (!v && vivos.length === 1) v = { equipe: 'solo', ids: [vivos[0].id] };
        if (!v && vivos.length === 0) v = { equipe: 'empate', ids: [] };
      } else {
        const xer = this.jogadores.find((j) => j.papel === 'xerife');
        if (!xer.vivo) {
          // p. 1: Xerife eliminado — papel solo vence só se for o único vivo; senão, Fora-da-lei
          if (vivos.length === 1 && CFG.PAPEIS_SOLO.includes(vivos[0].papel)) {
            v = { equipe: vivos[0].papel, ids: [vivos[0].id] };
          } else {
            v = { equipe: 'foraDaLei', ids: this.jogadores.filter((j) => j.papel === 'foraDaLei').map((j) => j.id) };
          }
        } else if (!vivos.some((j) => j.papel === 'foraDaLei' || CFG.PAPEIS_SOLO.includes(j.papel))) {
          v = { equipe: 'xerife', ids: this.jogadores.filter((j) => j.papel === 'xerife' || j.papel === 'delegado').map((j) => j.id) };
        }
      }
      if (v) this._declararVitoria(v);
    }

    _declararVitoria(v) {
      this.vencedor = v;
      this.jogadores.forEach((j) => { j.papelVisivel = true; });
      this._log(T.log.vitoria(T.fim.titulos[v.equipe]));
    }
  }

  const API = { Jogo, ErroRegra, distancia, alcancesDoTiro, embaralhar };
  if (isNode) module.exports = API; else root.BangMotor = API;
})(typeof self !== 'undefined' ? self : this);
