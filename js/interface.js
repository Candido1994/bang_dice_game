/* Camada de interface: só renderiza o estado do motor e dispara ações.
 * Suporta jogadores humanos (hot-seat) e robôs (IA tática via BangBot). */
(function () {
  'use strict';
  const T = window.BangTextos;
  const CFG = window.BangConfig;
  const { Jogo } = window.BangMotor;
  const Bot = window.BangBot;

  const VELOCIDADES = { lenta: 1400, normal: 700, rapida: 200 };

  const ui = {
    tela: 'inicio', // inicio | revelacao | mesa
    qtd: 4,
    nomes: [],
    bots: Array(8).fill(false),
    exp: { trilhos: false, sol: false, saloon: false, mortosCalados: false },
    jogo: null,
    mem: null,
    pausado: false,
    velocidade: 'lenta',
    revIdx: 0,
    revMostrando: false,
    turnoConfirmado: -1,
    mostrarPapel: false,
    dobrar: false,
    kitSel: [],
    descSel: [],
    tutorial: false,
  };

  const $app = document.getElementById('app');
  const $aviso = document.getElementById('aviso');
  let avisoTimer = null;
  let botTimer = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomePers = (id) => CFG.PERSONAGENS.find((c) => c.id === id).nome;
  const infoFace = (d) => (d.trem ? T.facesTrem[d.face] : T.faces[d.face]);

  function quemDecide(jogo) {
    if (!jogo || !jogo.pendente) return -1;
    const pd = jogo.pendente;
    if (pd.tipo === 'bart' || pd.tipo === 'pedro') return pd.jogador;
    return jogo.atual;
  }
  function temBots() { return ui.jogo && ui.jogo.jogadores.some((j) => ui.bots[j.id]); }
  function todosBots() { return ui.jogo && ui.jogo.jogadores.every((j) => ui.bots[j.id]); }
  function ehTurnoBot() {
    if (!ui.jogo || ui.jogo.vencedor || ui.tela !== 'mesa') return false;
    const id = quemDecide(ui.jogo);
    return id >= 0 && ui.bots[id];
  }

  function limparTimerBot() {
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
  }

  function agendarBot() {
    limparTimerBot();
    if (!ehTurnoBot() || ui.pausado) return;
    // Se um humano ainda precisa confirmar a tela de passe, não dispara
    if (!ui.bots[ui.jogo.atual] && ui.turnoConfirmado !== ui.jogo.turno) return;
    botTimer = setTimeout(() => {
      botTimer = null;
      if (!ehTurnoBot() || ui.pausado) return;
      const r = Bot.executarPasso(ui.jogo, ui.mem);
      if (!r.ok) { ui.pausado = true; avisar(r.erro); }
      render();
    }, VELOCIDADES[ui.velocidade] || 400);
  }

  function avisar(msg) {
    $aviso.textContent = msg;
    $aviso.hidden = false;
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => { $aviso.hidden = true; }, 4000);
  }
  function exec(r) {
    if (!r.ok) avisar(r.erro);
    render();
  }

  // ---------- telas ----------
  function telaInicio() {
    while (ui.nomes.length < 8) ui.nomes.push(T.ui.nomePadrao(ui.nomes.length + 1));
    const opcoes = [3, 4, 5, 6, 7, 8].map((n) => `<option value="${n}" ${n === ui.qtd ? 'selected' : ''}>${n}</option>`).join('');
    const campos = Array.from({ length: ui.qtd }, (_, i) => {
      const bot = ui.bots[i];
      return `<div class="linha-jogador">
        <label>${esc(T.ui.nomeDoJogador(i + 1))}
          <input data-nome="${i}" maxlength="20" value="${esc(ui.nomes[i])}"></label>
        <button type="button" class="btn-bot ${bot ? 'ativo' : 'sec'}" data-acao="toggleBot" data-i="${i}">
          ${bot ? '🤖 ' + esc(T.ui.robo) : '👤 ' + esc(T.ui.humano)}
        </button>
      </div>`;
    }).join('');
    const pacotesHtml = CFG.PACOTES.map((k) => {
      const pk = T.pacotes[k];
      return `<label class="exp-item">
        <input type="checkbox" data-exp="${k}" ${ui.exp[k] ? 'checked' : ''}>
        <span><b>${esc(pk.nome)}</b><br><small>${esc(pk.desc)}</small></span>
      </label>`;
    }).join('');
    const subSaloon = ui.exp.saloon ? `<label class="exp-sub">
      <input type="checkbox" data-exp="mortosCalados" ${ui.exp.mortosCalados ? 'checked' : ''}>
      <span>${esc(T.ui.mortosCalados)}</span></label>` : '';
    const ativas = CFG.PACOTES.filter((k) => ui.exp[k]).length;
    const resumoModo = ativas === 0 ? T.ui.baseApenas : CFG.PACOTES.filter((k) => ui.exp[k]).map((k) => T.pacotes[k].nome).join(' + ');

    return `<div class="tela">
      <h1>🤠 ${esc(T.titulo)}</h1><p>${esc(T.ui.subtitulo)}</p>
      <div class="cartao">
        <div class="campos">
          <label>${esc(T.ui.numJogadores)}<select id="qtd">${opcoes}</select></label>
          <div class="acoes">
            <button type="button" class="sec" data-acao="todosHumanos">👤 ${esc(T.ui.todosHumanos)}</button>
            <button type="button" class="sec" data-acao="todosRobos">🤖 ${esc(T.ui.todosRobos)}</button>
          </div>
          ${campos}
        </div>
        ${ui.qtd === 3 ? `<p>${esc(T.ui.aviso3)}</p>` : ''}
      </div>
      <div class="cartao">
        <h3>${esc(T.ui.expansoes)}</h3>
        <div class="exp-lista">${pacotesHtml}${subSaloon}</div>
        <p class="exp-resumo"><b>${esc(T.ui.modoJogo)}:</b> ${esc(resumoModo)}</p>
      </div>
      <div class="acoes">
        <button class="grande" data-acao="iniciar">${esc(T.ui.iniciar)}</button>
        <button class="sec grande" data-acao="simular">🤖 ${esc(T.ui.simularPartida)}</button>
        <button class="sec grande" data-acao="tutorial">${esc(T.ui.comoJogar)}</button>
      </div>
    </div>`;
  }

  function blocoPrivado(p, jogo, tituloPapel) {
    const per = T.personagens[p.personagem];
    const papel = T.papeis[p.papel];
    const obj = jogo.modo3 ? T.objetivos3[p.papel] : papel.objetivo;
    let extra = '';
    if (p.papel === 'cacador') {
      const alvoTxt = p.alvoCacador !== null ? jogo.jogadores[p.alvoCacador].nome : T.ui.semAlvo;
      extra = `<p><b>${esc(T.ui.alvoCacador)}:</b> ${esc(alvoTxt)} · <b>${esc(T.ui.eliminacoesCacador)}:</b> ${p.eliminacoesCacador}/${CFG.ELIMINACOES_CACADOR}</p>`;
    }
    return `<div class="cartao papel-secreto">
      <h3>${esc(tituloPapel || T.ui.seuPapel)}</h3>
      <p><span class="rotulo-papel ${p.papel}">${esc(papel.nome)}</span></p>
      <p><b>${esc(T.ui.objetivo)}:</b> ${esc(obj)}</p>
      ${extra}
      <h3>${esc(T.ui.seuPersonagem)}</h3>
      <p><b>${esc(nomePers(p.personagem))}</b> — ${T.ui.vida}: ${p.vidaMax}</p>
      <p><b>${esc(T.ui.habilidade)}:</b> ${esc(per.habilidade)}<br><i>${esc(per.nota)}</i></p>
    </div>`;
  }

  function proximoHumanoRev(de) {
    const js = ui.jogo.jogadores;
    for (let i = de; i < js.length; i++) {
      if (!ui.bots[js[i].id]) return i;
    }
    return -1;
  }

  function telaRevelacao() {
    const jogo = ui.jogo;
    const p = jogo.jogadores[ui.revIdx];
    if (!ui.revMostrando) {
      return `<div class="tela"><h1>${esc(T.ui.passeDispositivo(p.nome))}</h1><p>${esc(T.ui.passeSegredo)}</p>
        <button class="grande" data-acao="revVer">${esc(T.ui.estouPronto)}</button></div>`;
    }
    return `<div class="tela"><h2>${esc(p.nome)}</h2>${blocoPrivado(p, jogo)}
      <button class="grande" data-acao="revProximo">${esc(T.ui.esconderContinuar)}</button></div>`;
  }

  function telaPasse() {
    const p = ui.jogo.jogadorAtual;
    return `<div class="tela"><h1>${esc(T.ui.passeDispositivo(p.nome))}</h1><p>${esc(T.ui.passeSegredo)}</p>
      <button class="grande" data-acao="comecar">${esc(T.ui.comecarTurno)}</button></div>`;
  }

  function cartaoJogador(j, jogo, pd, botAtivo) {
    const atual = jogo.jogadorAtual;
    let valido = false; let cura = false; let dist = null; let acao = 'alvo'; let sel = false;
    if (!botAtivo && pd && j.vivo) {
      if (pd.tipo === 'tiro') valido = pd.opcoes.some((o) => o.id === j.id);
      else if (['cerveja', 'sid', 'marisol'].includes(pd.tipo)) { valido = pd.opcoes.includes(j.id); cura = true; }
      else if (['locomotiva', 'buzz', 'quitar', 'cobrar', 'interrogar'].includes(pd.tipo)) valido = pd.opcoes.includes(j.id);
      else if (pd.tipo === 'descarrilar') {
        valido = pd.opcoes.includes(j.id);
        acao = 'descToggle';
        sel = ui.descSel.includes(j.id);
      }
    }
    if (j.vivo && j.id !== atual.id) dist = jogo.distancia(atual.id, j.id);
    const mostrarPapelCard = j.papelVisivel || (todosBots() && j.id === atual.id);
    const papelTxt = mostrarPapelCard ? T.papeis[j.papel].nome : T.ui.papelOculto;
    const classes = ['jogador', j.id === atual.id ? 'atual' : '', j.vivo ? '' : 'morto',
      valido ? `alvo ${cura ? 'cura' : ''}` : '', sel ? 'selecionado' : '',
      !botAtivo && pd && (pd.tipo === 'tiro') && !valido && j.vivo && j.id !== atual.id ? 'fora-alcance' : ''].join(' ');
    const hab = T.personagens[j.personagem].habilidade;
    const extras = [];
    if (jogo.exp.trilhos) extras.push(`🛡️ ${j.blindagem} · 💰 ${j.pepitas}`);
    if (jogo.exp.sol) extras.push(`💧 ${j.cantis}`);
    if (jogo.exp.saloon && !jogo.modo3) extras.push(`🕵️ ${j.informantes}`);
    const favores = jogo.exp.saloon && j.favoresDevidos.length
      ? `<div class="favores">🤝 ${esc(T.ui.devePara(j.favoresDevidos.map((id) => jogo.jogadores[id].nome).join(', ')))}</div>` : '';

    return `<div class="${classes}" ${valido ? `data-acao="${acao}" data-id="${j.id}"` : ''} title="${esc(hab)}">
      ${dist !== null ? `<span class="distancia">${esc(T.ui.distancia(dist))}</span>` : ''}
      <div class="nome">${ui.bots[j.id] ? '🤖 ' : ''}${esc(j.nome)} ${j.id === atual.id ? '🎲' : ''}</div>
      <div>${esc(nomePers(j.personagem))}</div>
      <div><span class="rotulo-papel ${mostrarPapelCard ? j.papel : ''}">${esc(papelTxt)}</span>${j.vivo ? '' : ` · ${esc(T.ui.eliminado)}`}</div>
      <div><span class="vida">❤ ${j.vida}/${j.vidaMax}</span> · 🏹 ${j.flechas}</div>
      ${extras.length ? `<div class="recursos">${extras.join(' · ')}</div>` : ''}
      ${favores}
      <div class="hab">${esc(hab)}</div>
    </div>`;
  }

  function htmlDados(jogo, pd, botAtivo) {
    return `<div class="dados">${jogo.dados.map((d, i) => {
      if (!d.face) return `<button class="dado vazio ${d.trem ? 'trem' : ''}" disabled>${d.trem ? '🚂' : '?'}</button>`;
      const fixo = jogo.dadoFixo(i);
      const inf = infoFace(d);
      const cls = ['dado', d.trem ? 'trem' : '', d.travado ? 'travado' : '', fixo ? 'fixo' : '', d.usado ? 'usado' : '', d.resolvido ? 'resolvido' : '',
        pd && pd.dado === i ? 'foco' : ''].join(' ');
      const nota = d.travado ? T.ui.dadoTravado : fixo ? T.ui.dadoFixo : d.usado ? T.ui.dadoUsado : d.resolvido ? T.ui.dadoResolvido : '';
      return `<button class="${cls}" ${botAtivo ? 'disabled' : `data-acao="trava" data-i="${i}"`} title="${esc(inf.desc)}">${CFG.SIMBOLOS[d.face]}<small>${esc(inf.nome)}${nota ? ' · ' + esc(nota) : ''}</small></button>`;
    }).join('')}</div>`;
  }

  function painelAcao(jogo, pd, botAtivo) {
    const j = jogo.jogadorAtual;
    const evInfo = jogo.exp.sol
      ? `<div class="faixa-evento">${esc(T.ui.rodada)} ${jogo.rodada} · ${CFG.SIMBOLOS[jogo.eventoAtivo]} <b>${esc(T.eventos[jogo.eventoAtivo].nome)}</b>: ${esc(T.eventos[jogo.eventoAtivo].desc)}</div>` : '';
    const cab = `${evInfo}<div>${esc(T.ui.vez)} <b>${esc(j.nome)}</b> — ${esc(T.ui.rolagemInfo(jogo.rolagens, jogo.maxRolagens))} · ${esc(T.ui.pilhaFlechas)}: ${jogo.pilhaFlechas}</div>`;
    if (botAtivo) {
      const ator = jogo.jogadores[quemDecide(jogo)];
      return `${cab}<p>${esc(T.ui.botPensando(ator.nome))}</p>`;
    }
    let corpo = '';
    switch (pd.tipo) {
      case 'rolando': {
        const rest = jogo.maxRolagens - jogo.rolagens;
        const rolarTxt = jogo.rolagens === 0 ? T.ui.rolar : T.ui.rolarDeNovo(rest);
        const btnTom = jogo.exp.trilhos && j.personagem === 'tomTelegrafista' && jogo.rolagens > 0 && !jogo.bloqueado && !jogo.tomUsou
          ? `<button class="sec" data-acao="rolarTrem">${esc(T.ui.rolarTrem)}</button>` : '';
        corpo = `<p>${esc(jogo.rolagens === 0 ? T.ui.dicaRolarPrimeiro : T.ui.dicaTravar)}</p>
          <div class="acoes"><button data-acao="rolar" ${rest <= 0 || jogo.bloqueado ? 'disabled' : ''}>${esc(rolarTxt)}</button>
          ${btnTom}
          <button class="perigo" data-acao="resolver" ${jogo.rolagens === 0 ? 'disabled' : ''}>${esc(T.ui.resolver)}</button></div>`;
        break;
      }
      case 'sid': corpo = `<p>${esc(T.ui.escolhaSid)}</p><p>${esc(T.ui.alvoValidoDica)}</p>`; break;
      case 'marisol':
      case 'locomotiva':
        corpo = `<p>${esc(T.ui.prompts[pd.tipo])}</p><p>${esc(T.ui.alvoValidoDica)}</p>`; break;
      case 'buzz':
      case 'quitar':
      case 'cobrar':
      case 'interrogar':
        corpo = `<p>${esc(T.ui.prompts[pd.tipo])}</p><p>${esc(T.ui.alvoValidoDica)}</p>
          <div class="acoes"><button class="sec" data-acao="pular">${esc(T.ui.pular)}</button></div>`; break;
      case 'descarrilar': {
        const nomesSel = ui.descSel.map((id) => jogo.jogadores[id].nome).join(' ↔ ');
        corpo = `<p>${esc(T.ui.prompts.descarrilar)}</p><p>${nomesSel ? esc(nomesSel) : esc(T.ui.alvoValidoDica)}</p>
          <div class="acoes"><button data-acao="descOk" ${ui.descSel.length !== 2 ? 'disabled' : ''}>${esc(T.ui.confirmarSelecao)}</button></div>`;
        break;
      }
      case 'pepitas':
      case 'ana':
        corpo = `<p>${esc(T.ui.prompts[pd.tipo])}</p><div class="acoes">
          <button data-acao="bool" data-v="1">${esc(T.ui.sim)}</button>
          <button class="sec" data-acao="bool" data-v="0">${esc(T.ui.nao)}</button></div>`; break;
      case 'evento': {
        const ev = T.eventos[pd.evento];
        const btns = pd.opcoes.map((op) => `<button class="${op === 'nada' ? 'sec' : ''}" data-acao="evento" data-v="${op}">${esc(T.ui.escolhasEvento[op])}</button>`).join('');
        corpo = `<p>${esc(T.ui.prompts.evento(ev.nome))}</p><p><small>${esc(ev.desc)}</small></p><div class="acoes">${btns}</div>`;
        break;
      }
      case 'ver': {
        const alvo = jogo.jogadores[pd.alvo];
        corpo = `<div class="cartao papel-secreto"><p>${esc(T.ui.prompts.ver)}</p>
          <p><b>${esc(T.ui.papelDoAlvo(alvo.nome, T.papeis[pd.papel].nome))}</b></p>
          <button data-acao="verOk">${esc(T.ui.esconderContinuar)}</button></div>`;
        break;
      }
      case 'tiro':
        corpo = `<p>${esc(T.ui.escolhaTiro(T.faces[pd.face].nome, pd.ordem))}</p><p>${esc(T.ui.alvoValidoDica)}</p>
          ${pd.podeDobrar ? `<label><input type="checkbox" data-dobrar ${ui.dobrar ? 'checked' : ''}> ${esc(T.ui.dobrarSlab)}</label>` : ''}`;
        break;
      case 'cerveja': corpo = `<p>${esc(T.ui.escolhaCerveja)}</p><p>${esc(T.ui.alvoValidoDica)}</p>`; break;
      case 'bart': {
        const n = jogo.jogadores[pd.jogador].nome;
        corpo = `<p>${esc(T.ui.bartPergunta(n, pd.qtd, pd.max))}</p>${botoesNumero(pd.max)}`; break;
      }
      case 'pedro': {
        const n = jogo.jogadores[pd.jogador].nome;
        corpo = `<p>${esc(T.ui.pedroPergunta(n, pd.max))}</p>${botoesNumero(pd.max)}`; break;
      }
      case 'kit': {
        const linhas = pd.opcoes.map((o) => {
          const jj = jogo.jogadores[o.id];
          const sel = ui.kitSel.filter((x) => x === o.id).length;
          return `<div>${esc(jj.nome)} (🏹 ${o.flechas}) → <b>${sel}</b>
            <button class="sec" data-acao="kitMenos" data-id="${o.id}">−</button><button class="sec" data-acao="kitMais" data-id="${o.id}">+</button></div>`;
        }).join('');
        corpo = `<p>${esc(T.ui.kitPergunta(pd.max))}</p>${linhas}<div class="acoes">
          <button data-acao="kitOk">${esc(T.ui.confirmar)}</button><button class="sec" data-acao="kitNao">${esc(T.ui.semDescarte)}</button></div>`;
        break;
      }
      case 'fimTurno': corpo = `<div class="acoes"><button class="grande" data-acao="passar">${esc(T.ui.passarVez)}</button></div>`; break;
      default: break;
    }
    return cab + corpo;
  }
  function botoesNumero(max) {
    return `<div class="acoes">${Array.from({ length: max + 1 }, (_, n) => `<button data-acao="num" data-n="${n}">${n}</button>`).join('')}</div>`;
  }

  function painelSimulacao() {
    if (!temBots()) return '';
    return `<div class="cartao painel-sim">
      <h3>🤖 ${esc(T.ui.simulacao)}</h3>
      <div class="acoes">
        <button data-acao="pausarBot">${esc(ui.pausado ? T.ui.continuar : T.ui.pausar)}</button>
        ${ui.pausado && ehTurnoBot() ? `<button class="sec" data-acao="passoBot">${esc(T.ui.proximoPasso)}</button>` : ''}
        ${todosBots() ? `<button class="perigo" data-acao="irFim">${esc(T.ui.irAteFim)}</button>` : ''}
      </div>
      <label>${esc(T.ui.velocidade)}
        <select id="vel">
          <option value="lenta" ${ui.velocidade === 'lenta' ? 'selected' : ''}>${esc(T.ui.velLenta)}</option>
          <option value="normal" ${ui.velocidade === 'normal' ? 'selected' : ''}>${esc(T.ui.velNormal)}</option>
          <option value="rapida" ${ui.velocidade === 'rapida' ? 'selected' : ''}>${esc(T.ui.velRapida)}</option>
        </select>
      </label>
    </div>`;
  }

  function telaMesa() {
    const jogo = ui.jogo;
    if (jogo.vencedor) return telaFim();
    // Tela de passe só aparece para jogadores humanos
    if (!ui.bots[jogo.atual] && ui.turnoConfirmado !== jogo.turno) return telaPasse();
    const pd = jogo.pendente;
    const botAtivo = ehTurnoBot();
    const n = jogo.assentos.length;
    const assentos = jogo.assentos.map((id, i) => {
      const j = jogo.jogadores[id];
      const ang = Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x = 50 + 42 * Math.cos(ang);
      const y = 50 + 40 * Math.sin(ang);
      return `<div class="assento" style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%">${cartaoJogador(j, jogo, pd, botAtivo)}</div>`;
    }).join('');
    const atual = jogo.jogadorAtual;
    const refBase = CFG.FACES.map((f) => `<li>${CFG.SIMBOLOS[f]} <b>${esc(T.faces[f].nome)}:</b> ${esc(T.faces[f].desc)}</li>`).join('');
    const refTrem = jogo.exp.trilhos
      ? ['locomotiva', 'blindagem', 'pepita', 'descarrilamento'].map((f) => `<li>${CFG.SIMBOLOS[f]} <b>${esc(T.facesTrem[f].nome)}:</b> ${esc(T.facesTrem[f].desc)}</li>`).join('') : '';
    const refEv = jogo.exp.sol
      ? ['ceuLimpo', 'tempestade', 'miragem', 'seca', 'calor'].map((f) => `<li>${CFG.SIMBOLOS[f]} <b>${esc(T.eventos[f].nome)}:</b> ${esc(T.eventos[f].desc)}</li>`).join('') : '';
    const log = jogo.log.slice(-80).map((l) => `<p>${esc(l)}</p>`).join('');
    const blocoPapel = todosBots()
      ? blocoPrivado(atual, jogo, T.ui.identidadeDaVez(atual.nome))
      : (!ui.bots[atual.id] ? `<div class="cartao">
      ${ui.mostrarPapel && !jogo.modo3 ? blocoPrivado(atual, jogo) + `<button class="sec" data-acao="ocultarPapel">${esc(T.ui.ocultar)}</button>`
        : `<button class="sec" data-acao="verPapel">${esc(T.ui.verMeuPapel)}</button>`}
      ${jogo.modo3 ? `<p><b>${esc(T.ui.objetivo)}:</b> ${esc(T.objetivos3[atual.papel])}</p>` : ''}
    </div>` : '');

    return `<div class="jogo">
      <div class="mesa">
        ${assentos}
        <div class="centro"><div class="painel">${painelAcao(jogo, pd, botAtivo)}</div>${htmlDados(jogo, pd, botAtivo)}</div>
      </div>
      <div class="lateral">
        ${painelSimulacao()}
        ${blocoPapel}
        <div><h3>${esc(T.ui.logTitulo)}</h3><div class="log" id="log">${log}</div></div>
        <details class="cartao"><summary>${esc(T.ui.verRegrasDados)}</summary><ul class="ref">${refBase}${refTrem}${refEv}</ul></details>
        <button class="sec" data-acao="tutorial">${esc(T.ui.comoJogar)}</button>
      </div></div>`;
  }

  function telaFim() {
    const jogo = ui.jogo;
    const v = jogo.vencedor;
    const lista = jogo.jogadores.map((j) => `<li ${v.ids.includes(j.id) ? 'style="font-weight:bold"' : ''}>${v.ids.includes(j.id) ? '🏆 ' : ''}${ui.bots[j.id] ? '🤖 ' : ''}${esc(j.nome)} — ${esc(nomePers(j.personagem))} — ${esc(T.papeis[j.papel].nome)}${j.vivo ? '' : ' (' + esc(T.ui.eliminado) + ')'}</li>`).join('');
    const log = jogo.log.map((l) => `<p>${esc(l)}</p>`).join('');
    return `<div class="tela"><h1>${esc(T.ui.fimTitulo)}</h1><h2>${esc(T.fim.titulos[v.equipe])}</h2>
      <div class="cartao"><h3>${esc(T.ui.papeisRevelados)}</h3><ul>${lista}</ul></div>
      <div class="log" id="log">${log}</div><br>
      <button class="grande" data-acao="novo">${esc(T.ui.jogarDeNovo)}</button></div>`;
  }

  function modalTutorial() {
    return `<div class="modal"><div class="cartao"><h2>${esc(T.ui.comoJogar)}</h2><ol>${T.tutorial.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
      <button data-acao="fecharTutorial">${esc(T.ui.fechar)}</button></div></div>`;
  }

  function render() {
    limparTimerBot();
    let html = '';
    if (ui.tela === 'inicio') html = telaInicio();
    else if (ui.tela === 'revelacao') html = telaRevelacao();
    else html = telaMesa();
    if (ui.tutorial) html += modalTutorial();
    $app.innerHTML = html;
    const log = document.getElementById('log');
    if (log) log.scrollTop = log.scrollHeight;
    agendarBot();
  }

  // ---------- eventos ----------
  function iniciar(forcarTodosRobos = false) {
    const nomes = ui.nomes.slice(0, ui.qtd).map((n) => n.trim());
    if (nomes.some((n) => !n)) return avisar(T.erros.nomeVazio);
    if (new Set(nomes.map((n) => n.toLowerCase())).size !== nomes.length) return avisar(T.erros.nomeRepetido);
    if (forcarTodosRobos) {
      for (let i = 0; i < ui.qtd; i++) ui.bots[i] = true;
    }
    ui.jogo = Jogo.criar({ nomes, expansoes: { ...ui.exp } });
    ui.mem = Bot.criarMemoria();
    ui.pausado = false;
    ui.revMostrando = false; ui.turnoConfirmado = -1; ui.mostrarPapel = false;
    ui.descSel = []; ui.kitSel = [];
    const primeiroHum = ui.jogo.modo3 ? -1 : proximoHumanoRev(0);
    if (primeiroHum < 0) {
      ui.tela = 'mesa';
    } else {
      ui.revIdx = primeiroHum;
      ui.tela = 'revelacao';
    }
    render();
  }

  const acoes = {
    iniciar: () => iniciar(false),
    simular: () => iniciar(true),
    toggleBot: (el) => { const i = Number(el.dataset.i); ui.bots[i] = !ui.bots[i]; render(); },
    todosHumanos: () => { ui.bots.fill(false); render(); },
    todosRobos: () => { ui.bots.fill(true); render(); },
    pausarBot: () => { ui.pausado = !ui.pausado; render(); },
    passoBot: () => {
      if (ehTurnoBot()) {
        const r = Bot.executarPasso(ui.jogo, ui.mem);
        if (!r.ok) avisar(r.erro);
        render();
      }
    },
    irFim: () => {
      if (!todosBots()) return;
      limparTimerBot();
      let passos = 0;
      while (!ui.jogo.vencedor && ++passos <= 20000) {
        const r = Bot.executarPasso(ui.jogo, ui.mem);
        if (!r.ok) { avisar(r.erro); break; }
      }
      render();
    },
    tutorial: () => { ui.tutorial = true; render(); },
    fecharTutorial: () => { ui.tutorial = false; render(); },
    revVer: () => { ui.revMostrando = true; render(); },
    revProximo: () => {
      ui.revMostrando = false;
      const prox = proximoHumanoRev(ui.revIdx + 1);
      if (prox < 0) ui.tela = 'mesa';
      else ui.revIdx = prox;
      render();
    },
    comecar: () => { ui.turnoConfirmado = ui.jogo.turno; ui.mostrarPapel = false; ui.dobrar = false; ui.descSel = []; render(); },
    verPapel: () => { ui.mostrarPapel = true; render(); },
    ocultarPapel: () => { ui.mostrarPapel = false; render(); },
    rolar: () => exec(ui.jogo.rolar()),
    rolarTrem: () => exec(ui.jogo.rolarTrem()),
    resolver: () => exec(ui.jogo.finalizarRolagem()),
    passar: () => exec(ui.jogo.passarVez()),
    trava: (el) => exec(ui.jogo.alternarTrava(Number(el.dataset.i))),
    alvo: (el) => {
      const id = Number(el.dataset.id);
      const pd = ui.jogo.pendente;
      const resp = pd.tipo === 'tiro' ? { alvo: id, dobrar: ui.dobrar } : id;
      ui.dobrar = false; ui.kitSel = [];
      exec(ui.jogo.responder(resp));
    },
    pular: () => exec(ui.jogo.responder(null)),
    bool: (el) => exec(ui.jogo.responder(el.dataset.v === '1')),
    evento: (el) => exec(ui.jogo.responder(el.dataset.v)),
    verOk: () => exec(ui.jogo.responder(true)),
    descToggle: (el) => {
      const id = Number(el.dataset.id);
      const idx = ui.descSel.indexOf(id);
      if (idx >= 0) ui.descSel.splice(idx, 1);
      else if (ui.descSel.length < 2) ui.descSel.push(id);
      render();
    },
    descOk: () => { const par = ui.descSel.slice(); ui.descSel = []; exec(ui.jogo.responder(par)); },
    num: (el) => exec(ui.jogo.responder(Number(el.dataset.n))),
    kitMais: (el) => {
      const pd = ui.jogo.pendente; const id = Number(el.dataset.id);
      const o = pd.opcoes.find((x) => x.id === id);
      if (ui.kitSel.length < pd.max && ui.kitSel.filter((x) => x === id).length < o.flechas) ui.kitSel.push(id);
      render();
    },
    kitMenos: (el) => {
      const i = ui.kitSel.lastIndexOf(Number(el.dataset.id));
      if (i >= 0) ui.kitSel.splice(i, 1);
      render();
    },
    kitOk: () => { const s = ui.kitSel; ui.kitSel = []; exec(ui.jogo.responder(s)); },
    kitNao: () => { ui.kitSel = []; exec(ui.jogo.responder([])); },
    novo: () => { limparTimerBot(); ui.tela = 'inicio'; ui.jogo = null; render(); },
  };

  $app.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-acao]');
    if (el && acoes[el.dataset.acao]) acoes[el.dataset.acao](el);
  });
  $app.addEventListener('change', (ev) => {
    if (ev.target.id === 'qtd') { ui.qtd = Number(ev.target.value); render(); }
    if (ev.target.id === 'vel') { ui.velocidade = ev.target.value; render(); }
    if (ev.target.hasAttribute('data-dobrar')) ui.dobrar = ev.target.checked;
    if (ev.target.dataset.exp) {
      ui.exp[ev.target.dataset.exp] = ev.target.checked;
      if (!ui.exp.saloon) ui.exp.mortosCalados = false;
      render();
    }
  });
  $app.addEventListener('input', (ev) => {
    if (ev.target.dataset.nome !== undefined) ui.nomes[Number(ev.target.dataset.nome)] = ev.target.value;
  });

  render();
})();
