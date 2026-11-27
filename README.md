# Brawlitaire

Paciência com cartas que têm poderes.

O jogador joga paciência clássica (Klondike, comprando uma carta por vez), mas algumas cartas
carregam poderes. Os bons dão pontos ao mover as cartas pela mesa, e não só na fundação. Os ruins
atrapalham. E há **maldições surpresa** escondidas em cartas comuns, que só aparecem quando a carta
é revelada ou movida. Cada fase tem uma meta de pontos: bateu a meta, escolhe uma bênção e passa
para a próxima luta, com meta maior e mais cartas ruins.

## Rodar

Precisa de Node 20 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:8766
npm test         # testes do motor de regras
npm run build    # gera dist/, pronto para GitHub Pages
```

## Como jogar

- **Arraste** a carta (ou a sequência) até o destino. Não há lance automático: clicar numa carta não a move.
- Clique no monte para comprar. Quando ele acaba, dá para reciclar o descarte enquanto houver voltas.

## Pontuação

| Lance | Pontos |
|---|---|
| Par novo no tableau | 3 por carta movida × combo |
| Rei numa coluna vazia | 5 × combo |
| Fundação | (valor + 5) × combo; A = 1, J = 11, Q = 12, K = 13 |
| Revelar carta virada | +5 |

Um par (carta de baixo + carta de cima) só pontua na primeira vez, então desfazer e refazer o
mesmo lance não rende pontos. O combo sobe a cada lance que pontua (+0,25 no tableau, +0,5 na
fundação, até ×6) e volta a ×1 quando você compra do monte.

## Poderes visíveis

| Poder | Tipo | Efeito |
|---|---|---|
| ➤ Soco | bom | +20 quando você a coloca sobre outra carta |
| ⤴ Gancho | bom | +25 quando outra carta é colocada sobre ela |
| ×2 Dobro | bom | dobra os pontos que ela gera |
| ▲ Fúria | bom | o combo sobe +1 sempre que ela pontua |
| ★ Ouro | bom | +40 ao chegar à fundação |
| ↻ Fôlego | bom | +1 volta no monte ao chegar à fundação |
| ≋ Eco | bom | ao pontuar, repete os pontos do lance anterior |
| ⊗ Corrente | ruim | fica presa até você fazer 3 lances que pontuam |
| ▼ Peso | ruim | gera só metade dos pontos |
| ❄ Gelo | ruim | zera o combo quando é revelada |

## Maldições surpresa

Ficam escondidas: a carta parece comum até a maldição disparar.

| Maldição | Dispara | Efeito |
|---|---|---|
| Emboscada | ao revelar | −25 pontos |
| Terremoto | ao revelar | o descarte volta embaralhado para o monte e o combo zera |
| Armadilha | ao mover | −20 pontos e o combo zera |
| Sanguessuga | ao mover | perde 15% dos pontos (mínimo 10) |
| Contágio | ao mover | a carta de baixo ganha Peso |
| Algema | ao mover | a carta de baixo fica presa por 3 lances |

## Fases e bênçãos

- Meta da fase 1: 250 pontos; cada fase multiplica a meta por 1,4.
- Cada fase tem 8 cartas boas, 2 ruins (+1 por fase) e 3 maldições surpresa (+1 a cada duas fases).
- Sem lances úteis e sem voltas no monte antes da meta: nocaute, e a corrida recomeça da fase 1.
- Ao vencer, escolha 1 entre 3 bênçãos, que valem até o fim da corrida. Uma delas, Olho clínico,
  marca as maldições surpresa com "?".

## Código

- `src/engine/`: regras puras em TypeScript, sem dependência de tela. Toda ação devolve uma lista
  de eventos (lance, revelação, pontos, poder, maldição, fim de fase).
- `src/view/`: mesa em PixiJS com animações GSAP; ela lê os eventos para tocar os efeitos.
- `src/ui/`: placar, painéis e regras em HTML.
- `tests/`: testes do motor em Vitest.

## Status

Protótipo jogável. Os números (metas, pontos dos poderes, quantidade de cartas) ainda não foram
balanceados com partidas reais.
