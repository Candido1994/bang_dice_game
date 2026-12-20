# Regras extraídas do manual (PDF original, 2 páginas)

Citações "p. N" referem-se à página do PDF.

## Glossário EN → pt-BR
| EN | pt-BR |
|---|---|
| Sheriff / Deputy / Outlaw / Renegade | Xerife / Delegado / Fora-da-lei / Renegado |
| Arrow | Flecha |
| Indian attack | Ataque dos Índios |
| Dynamite | Dinamite |
| Bull's Eye 1 / 2 | Tiro 1 / Tiro 2 |
| Beer | Cerveja |
| Gatling (Gun) | Gatling (Metralhadora Gatling) |
| Life point / Bullet | Ponto de vida / Bala |
| Re-roll | Rolar de novo |
| Eliminated | Eliminado |

## Componentes (p. 1)
5 dados (6 faces: Flecha, Dinamite, Tiro 1, Tiro 2, Cerveja, Gatling), 8 papéis, 16 personagens, 6 cartas-resumo, 9 flechas, fichas de vida.

## Preparação (p. 1)
4 jogadores: 1 Xerife, 1 Renegado, 2 Fora-da-lei · 5: +1 Delegado · 6: 3 Fora-da-lei, 1 Delegado · 7: 3 Fora-da-lei, 2 Delegados · 8: 2 Renegados, 3 Fora-da-lei, 2 Delegados.
Xerife visível, começa, e tem +2 de vida. Sentido horário.

## Turno (p. 1)
Rolar 5 dados, até 2 re-rolagens (3 rolagens no total), Dinamite nunca é re-rolada, Flechas resolvem na hora. Depois: Dinamite, Tiros 1 e 2 (atribuídos e resolvidos juntos), Cerveja, Gatling.

## Vitória (p. 1)
Xerife eliminado: Renegado vence se for o único vivo; senão, Fora-da-lei. Todos os Fora-da-lei e Renegados eliminados: Xerife e Delegados. Eliminação simultânea total: Fora-da-lei.

## 3 jogadores (p. 2)
Delegado, Fora-da-lei e Renegado, papéis públicos. Delegado começa. Delegado → Renegado → Fora-da-lei → Delegado: vence quem elimina pessoalmente seu alvo; se outro o eliminar, os dois sobreviventes lutam até o último.

## Personagens (p. 2)
Ver `js/config.js` (vida) e `js/textos.js` (habilidades).

## Decisões sobre ambiguidades
- A1 (correção): o manual descreve os **16** personagens; todos foram implementados.
- A2: cada dado tem uma face de cada símbolo.
- A3/A4/A6: eliminação ocorre ao chegar a 0 de vida, sem ressurreição; se o jogador da vez é eliminado, o turno acaba.
- Jesse Jones: o limite de 4 vidas é avaliado no início da etapa das Cervejas (exemplo da p. 2: 4 vidas + 2 Cervejas = +4).
- El Gringo: 1 flecha por ataque (Tiro ou Gatling) que o fizer perder vida.
- Ordem entre tiros e Cervejas: sempre a fixa do manual; o jogador só escolhe alvos.
- 3 jogadores, eliminação simultânea de todos: empate (o manual não prevê).
- Black Jack: dinamites só podem ser re-roladas enquanto o total for menor que 3.
