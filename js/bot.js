/* Sistema de jogada automática (IA tática) para Bang! O Jogo de Dados.
 * Módulo puro (sem DOM): funciona no navegador e no Node.js.
 * Cada robô decide com base no seu papel, objetivo, personagem e informações públicas
 * (mais papéis que ele próprio descobriu via Interrogatório). */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const CFG = isNode ? require('./config.js') : root.BangConfig;
  const { Jogo, alcancesDoTiro } = isNode ? require('./motor.js') : root.BangMotor;

  function criarMemoria() {
    return {
      logIdx: 0,
      conhecidos: {}, // botId -> { alvoId: papel }
      atacouXerife: {}, // id -> contagem
      curouXerife: {}, // id -> contagem
    };
  }

  /* Observa novas entradas do log público para inferir aliados e inimigos do Xerife. */
  function atualizarMemoria(jogo, mem) {
    const xer = jogo.jogadores.find((j) => j.papel === 'xerife');
    if (!xer) { mem.logIdx = jogo.log.length; return; }
    const nomeXer = xer.nome;
    while (mem.logIdx < jogo.log.length) {
      const linha = jogo.log[mem.logIdx++];
      for (const j of jogo.jogadores) {
        if (j.id === xer.id) continue;
        if (linha.startsWith(`${j.nome} acertou ${nomeXer},`)) {
          mem.atacouXerife[j.id] = (mem.atacouXerife[j.id] || 0) + 1;
        } else if (linha.startsWith(`${j.nome} usou a Cerveja: ${nomeXer} ganhou`)
          || linha.startsWith(`${j.nome} (Sid Ketchum) fez ${nomeXer} ganhar`)) {
          mem.curouXerife[j.id] = (mem.curouXerife[j.id] || 0) + 1;
        }
      }
    }
  }

  function papelConhecido(jogo, mem, atorId, alvo) {
    if (alvo.id === atorId || alvo.papelVisivel) return alvo.papel;
    return (mem.conhecidos[atorId] && mem.conhecidos[atorId][alvo.id]) || null;
  }

  /* Pontuação de hostilidade de `ator` contra `alvo`:
   * positivo = inimigo (bom alvo para Tiro), negativo = aliado (bom alvo para Cerveja). */
  function pesoAlvo(jogo, mem, ator, alvo) {
    if (ator.id === alvo.id) return -100;
    const vivos = jogo.vivos();
    const pap = papelConhecido(jogo, mem, ator.id, alvo);
    const atacouX = mem.atacouXerife[alvo.id] || 0;
    const curouX = mem.curouXerife[alvo.id] || 0;
    const suspeitaBarao = jogo.exp.trilhos && alvo.pepitas >= 4 ? 35 : 0;
    const suspeitaAgiota = jogo.exp.saloon && jogo.devedoresDe(alvo.id).length >= 2 ? 35 : 0;
    const bonusFinalizar = alvo.vida <= 2 ? 20 : 0;

    // Modo 3 jogadores (p. 2): alvo direto
    if (jogo.modo3) {
      const meuAlvo = CFG.ALVO_3[ator.papel];
      if (alvo.papel === meuAlvo) return 100 + bonusFinalizar;
      const alvoObj = jogo.jogadores.find((j) => j.papel === meuAlvo);
      return alvoObj && !alvoObj.vivo ? 100 + bonusFinalizar : 15;
    }

    const xer = jogo.jogadores.find((j) => j.papel === 'xerife');
    const xerCritico = xer && xer.vivo && xer.vida <= 3;
    const outrosAlemXer = vivos.filter((j) => j.id !== ator.id && j.papel !== 'xerife').length;

    switch (ator.papel) {
      case 'xerife':
        if (pap === 'foraDaLei') return 105 + bonusFinalizar;
        if (pap && CFG.PAPEIS_SOLO.includes(pap)) return 85 + bonusFinalizar;
        if (pap === 'delegado') return -95;
        return 25 + atacouX * 30 - curouX * 25 + suspeitaBarao + suspeitaAgiota;

      case 'delegado':
        if (alvo.papel === 'xerife') return -130;
        if (pap === 'foraDaLei') return 105 + bonusFinalizar;
        if (pap && CFG.PAPEIS_SOLO.includes(pap)) return 90 + bonusFinalizar;
        if (pap === 'delegado') return -85;
        return 20 + atacouX * 35 - curouX * 20 + suspeitaBarao + suspeitaAgiota;

      case 'foraDaLei':
        if (alvo.papel === 'xerife') return 120 + (alvo.vida <= 4 ? 30 : 0);
        if (pap === 'delegado') return 65 + bonusFinalizar;
        if (pap && CFG.PAPEIS_SOLO.includes(pap)) return 55 + bonusFinalizar;
        if (pap === 'foraDaLei') return -70;
        return 15 + curouX * 25 - atacouX * 20 + suspeitaBarao + suspeitaAgiota;

      case 'renegado':
        if (alvo.papel === 'xerife') return outrosAlemXer === 0 ? 130 + bonusFinalizar : (xerCritico ? -95 : -20);
        if (pap === 'foraDaLei') return 95 + bonusFinalizar;
        if (pap && CFG.PAPEIS_SOLO.includes(pap)) return 90 + bonusFinalizar;
        if (pap === 'delegado') return 65 + bonusFinalizar;
        return 45 + atacouX * 25 + suspeitaBarao + suspeitaAgiota + bonusFinalizar;

      case 'barao':
        if (alvo.papel === 'xerife') return outrosAlemXer === 0 ? 130 : (xerCritico ? -80 : -15);
        // Evita quem pode roubar suas Pepitas e foca em ameaças
        return 40 + atacouX * 20 + (alvo.vida <= 2 ? 15 : 0) + suspeitaAgiota;

      case 'cacador':
        if (ator.alvoCacador === alvo.id) return 140 + (alvo.vida <= 3 ? 35 : 0);
        if (ator.alvoCacador === null) {
          // Joga como Renegado
          if (alvo.papel === 'xerife') return outrosAlemXer === 0 ? 130 : (xerCritico ? -90 : -20);
          return 60 + bonusFinalizar;
        }
        if (alvo.papel === 'xerife') return xerCritico ? -85 : -15;
        return 20 + atacouX * 15 + suspeitaBarao + suspeitaAgiota;

      case 'agiota': {
        if (alvo.papel === 'xerife') return outrosAlemXer === 0 ? 130 : (xerCritico ? -85 : -10);
        // Não quer matar quem já lhe deve Favor!
        const jaDeve = alvo.favoresDevidos.includes(ator.id);
        if (jaDeve) return alvo.vida <= 2 ? -60 : 5;
        return 40 + atacouX * 20 + suspeitaBarao + bonusFinalizar;
      }

      default:
        return 20;
    }
  }

  /* Verifica se o dado `d` (índice `i`) deve ser travado pelo jogador `p`. */
  function deveTravarDado(jogo, mem, p, i) {
    const d = jogo.dados[i];
    if (!d.face || jogo.dadoFixo(i)) return false;
    const vivos = jogo.vivos();
    const nVivos = vivos.length;
    const ferido = p.vida <= Math.min(4, p.vidaMax - 2) || p.vida <= p.vidaMax - 3;

    if (d.trem) {
      if (d.face === 'pepita') return p.papel === 'barao' || p.personagem === 'clementineTrilhos' || p.pepitas >= 2;
      if (d.face === 'blindagem') {
        const maxB = p.personagem === 'rositaBlindada' ? 2 : CFG.BLINDAGEM_MAX;
        return p.blindagem < maxB && (ferido || p.papel === 'xerife' || p.papel === 'barao');
      }
      if (d.face === 'locomotiva') {
        // Útil se tiver alvo prioritário fora de alcance
        const melhor = vivos.filter((j) => j.id !== p.id).sort((a, b) => pesoAlvo(jogo, mem, p, b) - pesoAlvo(jogo, mem, p, a))[0];
        return !!(melhor && jogo.distancia(p.id, melhor.id) > 1);
      }
      return false;
    }

    switch (d.face) {
      case 'dinamite':
        // Só chega aqui se for Black Jack (< limite): nunca trava dinamite!
        return false;

      case 'flecha':
        // Re-rola flecha, exceto se restar 1 flecha na pilha e o bot estiver em perigo de morrer nos Índios
        return jogo.pilhaFlechas === 1 && p.flechas >= p.vida - 1 && p.personagem !== 'jourdonnais';

      case 'cerveja': {
        if (jogo.eventoAtivo === 'seca') {
          if (p.papel === 'agiota' && jogo.devedoresDe(p.id).length < (jogo.jogadores.length <= 5 ? 2 : CFG.AGIOTA_DEVEDORES)) return true;
          const aliadoFerido = vivos.some((j) => j.id !== p.id && j.vida < j.vidaMax && pesoAlvo(jogo, mem, p, j) < -30);
          return aliadoFerido;
        }
        if (p.personagem === 'jesseJones' && p.vida <= 4) return true;
        if (ferido) return true;
        if (p.papel === 'agiota') return true;
        if (p.personagem === 'slabTheKiller' && jogo.dados.some((x) => !x.trem && (x.face === 'tiro1' || x.face === 'tiro2'))) return true;
        if (p.personagem === 'padreIgnacio' && vivos.some((j) => j.id !== p.id && j.vida < j.vidaMax)) return true;
        const aliadoCritico = vivos.some((j) => j.id !== p.id && j.vida <= 4 && pesoAlvo(jogo, mem, p, j) < -40);
        return aliadoCritico;
      }

      case 'tiro1':
      case 'tiro2': {
        if (p.personagem === 'suzyLafayette' && ferido) {
          const qtdTiros = jogo.dados.filter((x) => !x.trem && (x.face === 'tiro1' || x.face === 'tiro2')).length;
          if (qtdTiros === 1) return false; // tenta ficar sem tiros para curar +2
        }
        const alc = alcancesDoTiro(p.personagem, d.face, nVivos, jogo.eventoAtivo);
        const temInimigo = vivos.some((j) => j.id !== p.id && alc.includes(jogo.distancia(p.id, j.id)) && pesoAlvo(jogo, mem, p, j) > 10);
        return temInimigo;
      }

      case 'gatling': {
        const qtdG = jogo.dados.filter((x) => !x.trem && x.face === 'gatling').length;
        const nec = p.personagem === 'willyTheKid' ? 2 : 3;
        // Evita ativar Gatling se vai matar o Xerife quando quer mantê-lo vivo
        const xer = jogo.jogadores.find((j) => j.papel === 'xerife');
        const mataXerifeIndesejado = xer && xer.vivo && xer.id !== p.id && xer.vida === 1
          && xer.personagem !== 'paulRegret' && pesoAlvo(jogo, mem, p, xer) < -30;
        if (mataXerifeIndesejado) return false;
        if (qtdG >= nec) return true;
        if (qtdG === nec - 1 && (p.flechas >= 2 || p.personagem === 'willyTheKid')) return true;
        if (p.personagem === 'kitCarlson' && p.flechas >= 2) return true;
        return false;
      }

      default:
        return false;
    }
  }

  /* Decide a próxima ação na fase 'rolando'. */
  function decidirRolagem(jogo, mem) {
    const p = jogo.jogadorAtual;
    if (jogo.rolagens === 0) return { acao: 'rolar' };
    if (jogo.rolagens >= jogo.maxRolagens || jogo.bloqueado) return { acao: 'resolver' };

    // Tom Telegrafista: se o Dado do Trem não vale a pena travar e ainda não usou a habilidade
    const idxTrem = jogo.dados.findIndex((d) => d.trem);
    if (idxTrem >= 0 && p.personagem === 'tomTelegrafista' && !jogo.tomUsou
      && !deveTravarDado(jogo, mem, p, idxTrem)) {
      return { acao: 'rolarTrem' };
    }

    // Se está a 1 dinamite de explodir e com vida baixa (e não é Black Jack), melhor parar!
    const din = jogo.dados.filter((d) => !d.trem && d.face === 'dinamite').length;
    if (din >= jogo._limiteDinamite() - 1 && p.vida <= 2 && p.personagem !== 'blackJack') {
      return { acao: 'resolver' };
    }

    // Ajusta travas um dado por vez (para o motor manter consistência e animação visível)
    let algumLivre = false;
    for (let i = 0; i < jogo.dados.length; i++) {
      if (jogo.dadoFixo(i)) continue;
      const querer = deveTravarDado(jogo, mem, p, i);
      if (jogo.dados[i].travado !== querer) {
        return { acao: 'trava', valor: i };
      }
      if (!querer) algumLivre = true;
    }

    return algumLivre ? { acao: 'rolar' } : { acao: 'resolver' };
  }

  /* Escolhe a melhor ação para o estado atual do jogo. */
  function decidirAcao(jogo, mem) {
    atualizarMemoria(jogo, mem);
    const pd = jogo.pendente;
    if (!pd) return null;
    const p = jogo.jogadorAtual;

    switch (pd.tipo) {
      case 'rolando':
        return decidirRolagem(jogo, mem);

      case 'fimTurno':
        return { acao: 'passar' };

      case 'sid': {
        // Cura o aliado mais ferido (ou a si mesmo)
        const melhor = pd.opcoes.slice().sort((a, b) => {
          const ja = jogo.jogadores[a]; const jb = jogo.jogadores[b];
          const scoreA = (ja.vida < ja.vidaMax ? 50 + (ja.vidaMax - ja.vida) * 10 : -50) - pesoAlvo(jogo, mem, p, ja);
          const scoreB = (jb.vida < jb.vidaMax ? 50 + (jb.vidaMax - jb.vida) * 10 : -50) - pesoAlvo(jogo, mem, p, jb);
          return scoreB - scoreA;
        })[0];
        return { acao: 'responder', valor: melhor };
      }

      case 'marisol': {
        const melhor = pd.opcoes.slice().sort((a, b) => {
          const ja = jogo.jogadores[a]; const jb = jogo.jogadores[b];
          const scoreA = (ja.cantis < 2 ? 40 : -30) - pesoAlvo(jogo, mem, p, ja);
          const scoreB = (jb.cantis < 2 ? 40 : -30) - pesoAlvo(jogo, mem, p, jb);
          return scoreB - scoreA;
        })[0];
        return { acao: 'responder', valor: melhor };
      }

      case 'pepitas': {
        const usar = p.papel === 'barao' ? p.vida <= 2 : (p.vida <= 4 || p.vida <= p.vidaMax - 2);
        return { acao: 'responder', valor: usar };
      }

      case 'ana': {
        const usar = p.vida <= p.vidaMax - 2 || p.cantis >= 2;
        return { acao: 'responder', valor: usar };
      }

      case 'evento': {
        const ev = pd.evento;
        const ruim = ev === 'calor' || (ev === 'seca' && p.vida <= 4);
        if (pd.opcoes.includes('trocar') && (ruim || ev === 'miragem')) return { acao: 'responder', valor: 'trocar' };
        if (pd.opcoes.includes('cantil') && (ev === 'calor' && p.vida <= 3 || ev === 'seca' && p.vida <= 3)) {
          return { acao: 'responder', valor: 'cantil' };
        }
        return { acao: 'responder', valor: 'nada' };
      }

      case 'quitar': {
        // Quita se o credor parece ser Agiota (≥2 devedores) e o bot tem folga de vida
        const perigoso = pd.opcoes.find((cid) => jogo.devedoresDe(cid).length >= 2);
        if (perigoso && p.vida >= 4) return { acao: 'responder', valor: perigoso };
        return { acao: 'responder', valor: null };
      }

      case 'cobrar': {
        if (p.papel === 'agiota' && p.vida > 2) return { acao: 'responder', valor: null };
        const precisaCura = p.vida <= p.vidaMax - (p.personagem === 'docSussurro' ? 2 : 1);
        const melhor = pd.opcoes.slice().sort((a, b) => pesoAlvo(jogo, mem, p, jogo.jogadores[b]) - pesoAlvo(jogo, mem, p, jogo.jogadores[a]))[0];
        if (precisaCura || p.personagem === 'samDoSaloon' || pesoAlvo(jogo, mem, p, jogo.jogadores[melhor]) > 20) {
          return { acao: 'responder', valor: melhor };
        }
        return { acao: 'responder', valor: null };
      }

      case 'interrogar': {
        const custoMin = p.personagem === 'corvoPreto' ? 0 : 1;
        if (custoMin > 0 && p.vida <= 3) return { acao: 'responder', valor: null };
        const alvo = pd.opcoes.slice().sort((a, b) => {
          const ja = jogo.jogadores[a]; const jb = jogo.jogadores[b];
          const ca = ja.personagem === 'madameRubi' ? 1 : 0;
          const cb = jb.personagem === 'madameRubi' ? 1 : 0;
          return (ca - cb) || (pesoAlvo(jogo, mem, p, jb) - pesoAlvo(jogo, mem, p, ja));
        })[0];
        if (custoMin > 0 && jogo.jogadores[alvo].personagem === 'madameRubi' && p.vida <= 4) {
          return { acao: 'responder', valor: null };
        }
        return { acao: 'responder', valor: alvo };
      }

      case 'ver': {
        if (!mem.conhecidos[p.id]) mem.conhecidos[p.id] = {};
        mem.conhecidos[p.id][pd.alvo] = pd.papel;
        return { acao: 'responder', valor: true };
      }

      case 'locomotiva': {
        // Escolhe a troca que deixa o maior inimigo a distância 1 ou 2
        const melhorInimigo = jogo.vivos().filter((j) => j.id !== p.id)
          .sort((a, b) => pesoAlvo(jogo, mem, p, b) - pesoAlvo(jogo, mem, p, a))[0];
        const melhor = pd.opcoes.slice().sort((a, b) => {
          if (!melhorInimigo) return 0;
          const assA = jogo.assentos.slice();
          const ia = assA.indexOf(p.id); const ja = assA.indexOf(a);
          [assA[ia], assA[ja]] = [assA[ja], assA[ia]];
          const assB = jogo.assentos.slice();
          const ib = assB.indexOf(p.id); const jb = assB.indexOf(b);
          [assB[ib], assB[jb]] = [assB[jb], assB[ib]];
          const dA = requireDist(jogo, p.id, melhorInimigo.id, assA);
          const dB = requireDist(jogo, p.id, melhorInimigo.id, assB);
          return dA - dB;
        })[0];
        return { acao: 'responder', valor: melhor };
      }

      case 'descarrilar': {
        // Troca os 2 primeiros candidatos que mais aproximam um inimigo do jogador atual
        const ord = pd.opcoes.slice().sort((a, b) => pesoAlvo(jogo, mem, p, jogo.jogadores[b]) - pesoAlvo(jogo, mem, p, jogo.jogadores[a]));
        return { acao: 'responder', valor: [ord[0], ord[ord.length - 1]] };
      }

      case 'tiro': {
        const melhor = pd.opcoes.slice().sort((a, b) => {
          const ja = jogo.jogadores[a.id]; const jb = jogo.jogadores[b.id];
          const pa = pesoAlvo(jogo, mem, p, ja) + (ja.vida <= 2 ? 15 : 0);
          const pb = pesoAlvo(jogo, mem, p, jb) + (jb.vida <= 2 ? 15 : 0);
          return pb - pa;
        })[0];
        const alvo = jogo.jogadores[melhor.id];
        const dobrar = pd.podeDobrar && pesoAlvo(jogo, mem, p, alvo) > 30 && p.vida >= 4;
        return { acao: 'responder', valor: { alvo: melhor.id, dobrar } };
      }

      case 'cerveja': {
        // Agiota prioriza criar novos devedores
        if (p.papel === 'agiota') {
          const novoDev = pd.opcoes.find((id) => id !== p.id
            && !jogo.jogadores[id].favoresDevidos.includes(p.id)
            && jogo.jogadores[id].favoresDevidos.length < CFG.MAX_DIVIDAS);
          if (novoDev !== undefined && p.vida >= 3) return { acao: 'responder', valor: novoDev };
        }
        // Jesse Jones com <= 4 vidas cura a si mesmo
        if (p.personagem === 'jesseJones' && p.vida <= 4 && pd.opcoes.includes(p.id)) {
          return { acao: 'responder', valor: p.id };
        }
        // Cura o aliado mais ferido (incluindo si mesmo)
        const melhor = pd.opcoes.slice().sort((a, b) => {
          const ja = jogo.jogadores[a]; const jb = jogo.jogadores[b];
          const precisaA = ja.vida < ja.vidaMax ? 60 + (ja.vidaMax - ja.vida) * 12 : -40;
          const precisaB = jb.vida < jb.vidaMax ? 60 + (jb.vidaMax - jb.vida) * 12 : -40;
          const scoreA = precisaA - pesoAlvo(jogo, mem, p, ja);
          const scoreB = precisaB - pesoAlvo(jogo, mem, p, jb);
          return scoreB - scoreA;
        })[0];
        return { acao: 'responder', valor: melhor };
      }

      case 'bart': {
        const bart = jogo.jogadores[pd.jogador];
        // Pega flecha se vida está baixa ou pilha tem folga
        let qtd = 0;
        for (let k = 1; k <= pd.max; k++) {
          const vidaRest = bart.vida - (pd.qtd - k);
          if (vidaRest <= 2 || (bart.flechas + k <= 2 && jogo.pilhaFlechas - k >= 2)) qtd = k;
        }
        return { acao: 'responder', valor: qtd };
      }

      case 'pedro':
        return { acao: 'responder', valor: pd.max };

      case 'kit': {
        const escolha = [];
        const ord = pd.opcoes.slice().sort((a, b) => pesoAlvo(jogo, mem, p, jogo.jogadores[a.id]) - pesoAlvo(jogo, mem, p, jogo.jogadores[b.id]));
        for (const o of ord) {
          for (let k = 0; k < o.flechas && escolha.length < pd.max; k++) escolha.push(o.id);
        }
        return { acao: 'responder', valor: escolha };
      }

      case 'buzz': {
        const melhor = pd.opcoes.slice().sort((a, b) => pesoAlvo(jogo, mem, p, jogo.jogadores[b]) - pesoAlvo(jogo, mem, p, jogo.jogadores[a]))[0];
        if (pesoAlvo(jogo, mem, p, jogo.jogadores[melhor]) > 0 || p.flechas >= 2) {
          return { acao: 'responder', valor: melhor };
        }
        return { acao: 'responder', valor: null };
      }

      default:
        return null;
    }
  }

  function requireDist(jogo, a, b, assentos) {
    const v = assentos.map((id) => jogo.jogadores[id]).filter((j) => j.vivo);
    const ia = v.findIndex((j) => j.id === a);
    const ib = v.findIndex((j) => j.id === b);
    if (ia < 0 || ib < 0) return 99;
    const n = v.length;
    const k = (ib - ia + n) % n;
    return Math.min(k, n - k);
  }

  /* Executa um único passo da IA no motor e retorna o resultado. */
  function executarPasso(jogo, mem) {
    if (jogo.vencedor || !jogo.pendente) return { ok: true, fim: true };
    const dec = decidirAcao(jogo, mem);
    if (!dec) return { ok: false, erro: 'Sem decisão disponível' };
    switch (dec.acao) {
      case 'rolar': return jogo.rolar();
      case 'rolarTrem': return jogo.rolarTrem();
      case 'trava': return jogo.alternarTrava(dec.valor);
      case 'resolver': return jogo.finalizarRolagem();
      case 'passar': return jogo.passarVez();
      case 'responder': return jogo.responder(dec.valor);
      default: return { ok: false, erro: 'Ação desconhecida' };
    }
  }

  /* Simula uma partida completa com IA até o fim. */
  function simularPartida(opts) {
    const jogo = Jogo.criar(opts);
    const mem = criarMemoria();
    let passos = 0;
    const maxPassos = opts.maxPassos || 20000;
    while (!jogo.vencedor) {
      if (++passos > maxPassos) throw new Error('Simulação excedeu o limite de passos');
      const r = executarPasso(jogo, mem);
      if (!r.ok) throw new Error(`Erro da IA (${jogo.pendente && jogo.pendente.tipo}): ${r.erro}`);
    }
    return {
      vencedor: jogo.vencedor,
      turnos: jogo.turno,
      rodadas: jogo.rodada,
      passos,
      vivos: jogo.vivos().map((j) => j.id),
      jogo,
    };
  }

  const API = { criarMemoria, atualizarMemoria, pesoAlvo, decidirAcao, executarPasso, simularPartida };
  if (isNode) module.exports = API; else root.BangBot = API;
})(typeof self !== 'undefined' ? self : this);
