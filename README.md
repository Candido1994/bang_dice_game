# Bang! O Jogo de Dados (versão local, pt-BR)

Jogo para 3 a 8 jogadores na mesma tela (hot-seat), em HTML + CSS + JavaScript puro, sem dependências.
Inclui o **jogo base** fiel ao manual original e **3 expansões opcionais e combináveis** (escolha 0, 1, 2 ou as 3 na tela inicial):

- **Trilhos de Ferro:** 6º dado (Dado do Trem) que troca assentos, dá Blindagem e Pepitas; 8 personagens; papel **Barão da Ferrovia**.
- **Sol a Pino:** eventos de rodada, Cantil e Tempestade Final a partir da rodada 10; 7 personagens; papel **Caçador de Recompensas**.
- **Noite no Saloon:** Favores públicos, Interrogatório secreto e opção *Mortos Calados*; 7 personagens; papel **Agiota**.

## Como rodar
1. Abra `index.html` no navegador (duplo clique). Não precisa de servidor.
2. Escolha o número de jogadores, digite os nomes e marque as expansões desejadas (ou deixe todas desmarcadas para o jogo base).
3. Clique em **Iniciar jogo**. Cada jogador vê seu papel em segredo na tela "Passe o dispositivo para…".

## Testes do motor de regras
```bash
node tests/motor.test.js
node tests/expansoes.test.js
node tests/bot.test.js
```

## Simulação automática (IA)
- **No navegador:** na tela inicial, alterne cada jogador entre **Humano** e **Robô** (ou clique em **Simular partida (IA)** para assistir a uma partida inteira automática). Na mesa, você pode **Pausar/Continuar**, avançar **Próximo passo**, mudar a **Velocidade** ou clicar em **Ir até o fim**.
- **No terminal (CLI):**
```bash
node simular.js                           # 100 partidas, 6 jogadores, jogo base
node simular.js 200 7 trilhos sol saloon  # 200 partidas, 7 jogadores, 3 expansões
node simular.js 1 6 todas --log           # 1 partida imprimindo o registro completo
```

## Estrutura
| Arquivo | Função |
|---|---|
| `index.html`, `css/estilo.css` | Página e estilos |
| `js/textos.js` | **Todos** os textos pt-BR |
| `js/config.js` | Dados do jogo: faces, papéis, personagens, expansões |
| `js/motor.js` | Motor de regras (sem DOM) |
| `js/interface.js` | Interface: só renderiza o estado e dispara ações |
| `tests/motor.test.js` | Testes do jogo base (59 testes) |
| `tests/expansoes.test.js` | Testes das 3 expansões e combinações (13 testes + 300 partidas simuladas) |
| `docs/regras_extraidas.md` | Extração das regras do PDF, glossário e decisões |

O PDF original (`BANG! Dice Game_Rules_ENG.pdf`) é a referência das citações "p. N".
