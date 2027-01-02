# Guia de design do Vaalet

Vale para toda tela, etiqueta ou texto novo. As cores e classes citadas estão em `src/renderer/src/styles.css`: use as que existem antes de criar outra. Se uma função pedir algo que não está aqui, resolva com o que há de mais parecido e acrescente a regra neste arquivo no mesmo pull request.

## Princípios

1. **O jogo vem primeiro.** Sobre a tela do jogo só aparece o que ajuda a decidir agora. Nada abre, toca ou pisca sozinho durante a partida.
2. **O número é a informação.** Preço, lucro e tempo têm o maior peso; rótulo e explicação ficam em `--dim`.
3. **Cor tem significado.** Moeda, ganho ou perda, aviso, ação principal. Nunca enfeite.
4. **Nunca só pela cor.** Sempre junto de texto, sinal ou forma: "div", "−", ★, "(parcial)".
5. **Dizer o que não se sabe.** Valor incompleto leva "parcial", "~" ou "?". Nunca um número que parece certo.

## Cores

| Uso | Variável | Cor |
| --- | --- | --- |
| Menu lateral | `--side` | `#121316` |
| Fundo da janela | `--bg` | `#18191d` |
| Cartões e grupos | `--raised` | `#212328` |
| Mouse em cima, item escolhido | `--hover` | `#2a2d33` |
| Campos | `--sunken` | `#101114` |
| Linhas | `--line` | `#34373e` |
| Contorno de controle | `--control` | `#6b707b` |
| Texto | `--text` | `#e4e5e9` |
| Texto secundário | `--dim` | `#a4a8b1` |
| Ação principal, ligado | `--brand` | `#a63a50` |
| Links, foco, ícone da aba aberta | `--brand-text` | `#eb9aa9` |
| Bom | `--good` | `#8fd0a5` |
| Aviso, parcial | `--warn` | `#f0b35e` |
| Erro, prejuízo | `--bad` | `#f59a8b` |
| Fundo do selo de perda | `--bad-soft` | `#42292b` |
| Divine | `--div` | `#ffd35c` |
| Caos | `--caos` | `#7fe0c0` |
| Exalted | `--ex` | `#b7c7e0` |
| Fundo das etiquetas no jogo | `--overlay` | `#121316` |

- Fundo mais claro quer dizer mais perto. Sem branco puro como fundo, sem degradê, sem área grande de vinho ou de outra cor viva.
- As cores de moeda são só para moeda. Lucro positivo usa a cor da moeda; negativo usa `--bad` e o sinal "−".
- Contraste mínimo: 7:1 nas etiquetas sobre o jogo e 4,5:1 na janela. Cor nova entra em `test/contrast.test.ts`.
- Exceção: a cor dos anéis de alcance é escolhida por quem joga.

## Letra

- **Sofia Sans** na janela e **Sofia Sans Condensed** (`--narrow`) sobre o jogo. As duas vão no app; não carregue fonte da internet.
- Tamanhos da janela: 22 px no título da página, 16 px no título de grupo, 15 px no texto, 14 px na ajuda, 13 px só em nota de rodapé. O destaque de um resumo usa 24 px.
- Sobre o jogo, nada abaixo de 14 px numa tela de 1080, menos a etiqueta que encolhe para caber no item.
- Negrito marca o dado, não a frase inteira. Sem CAIXA ALTA.

## Dinheiro, tempo e números

- Formate sempre com `src/shared/money.ts` e mostre com `<Price>`: é o que escolhe a moeda (Divine, senão Caos, senão Exalted), a cor e o tamanho dela. `formatPrice` na tabela, `stackText` num item, `totalText` num total, `signedPrice` em lucro.
- A moeda vem escrita depois do número: `1,86 div`, `9,3 caos`, `7,0 ex`.
- Formato brasileiro: `1.234,5`. Data e hora com `fmtDate`.
- Número em tabela fica à direita, com a classe `num`.
- Quem digita um valor escolhe a moeda ao lado do campo.

## Janela

- **Página:** `.page`, uma coluna de até 720 px (860 px com tabela), título vindo da aba e, se preciso, uma frase curta em `.hint`.
- **Grupos:** `section` com `h2` e um cartão `.rows`. Cada linha é um `Row`: rótulo e ajuda à esquerda, controle à direita. Sem cartão dentro de cartão.
- **Resumo de números:** blocos `.stat` lado a lado, rótulo em cima e valor embaixo. De três a cinco; o resto vai para a tabela.
- **Tabelas:** só linhas horizontais leves, cabeçalho em `--dim`, sem zebra. Coluna que repete outra sai.
- **Item que abre a própria página:** o nome na tabela é um botão `link`, e a página dele começa com `← Todos os …`, num `ghost small`.
- **Botões:** um principal por tela ou janela (vinho, sem classe). Os outros são `ghost`. Em linha ou cabeçalho, `small`. Remover um item de uma lista é o `×` do componente `Remove`, com `ask` quando a linha tem algo escrito e fica salva.
- **Botão só com ícone:** classe `icon`, 30 × 30, com um SVG de 18 px como os de `NavIcon.tsx`. Nada de caractere de texto como desenho: ele não fica centralizado.
- **Liga e desliga:** a chave (`input type="checkbox"` dentro de `.row`). Escolha entre poucas opções: `.choice`. Muitas: `select`.
- **Editar um item da tabela:** o nome, num botão `link`, abre um `<dialog>` com os campos, que valem na hora, e um botão Pronto. Para vários de uma vez, caixas na primeira coluna e a `.marked-bar` embaixo. O que foge do normal aparece em `--dim` sob o nome, sem coluna nova.
- **Selo de situação:** `.mark` ao lado do nome, com ícone e texto, só para o que muda como se lê a linha inteira, como "Perdido" (`.mark.bad`). No máximo um por linha; detalhe continua em `--dim`.
- **Dois modos na mesma janela:** um `.choice` no cabeçalho, com o modo de sempre primeiro. Trocar de modo não apaga o que foi marcado nem gasta busca.
- **Comparar com o item do jogador:** cada diferença inteira, sem quebrar no meio de outra, em `--good` ou `--bad`, sempre com "Ganha", "Perde" ou o sinal (+ ou −). Os atributos pedidos vêm primeiro.
- **Salvar:** a mudança vale ao sair do campo ou com Enter, sem botão Salvar. Criar algo novo é diferente: a página termina com Cancelar e o botão principal ("Criar lote"), e nada é gravado antes dele.
- **Link do jogador:** um botão de ícone na linha abre o campo, e o link salvo aparece embaixo como "Abrir" e o nome do site. Só vale endereço http ou https (`webLink`), e ele abre no navegador.
- **Texto longo:** recolhido em `<details>`, com um resumo que já responda o principal.
- **Aba nova:** nome em `TAB_NAMES` e ícone em `NavIcon.tsx` (20 × 20, traço de 1,6, sem preenchimento). Antes, veja se cabe numa aba que existe.
- A janela pode ter só 720 × 480: confira nesse tamanho.

## Avisos, perguntas e estados

- **Vazio:** diga o que fazer para ter o primeiro dado, com o atalho em `<Keys>`. Nunca uma tabela vazia.
- **Erro:** o que houve e o que ainda funciona, numa faixa `.banner`. Sem código de erro solto.
- **Apagar:** o componente `Confirm` abre um quadro preso ao botão, sem cobrir a linha nem encostar nos campos. A pergunta leva o nome do que sai, a frase de baixo diz o que se perde, e os botões ficam à direita: `ghost` para cancelar, que recebe o foco, e por último `danger` (contorno em `--bad`) com a ação por extenso, nunca "Sim". Esc ou um clique fora cancela. Nada salvo sai com um clique só; linha em branco e filtro de busca podem sair direto.
- **Janela por cima (`<dialog>`):** só quando a pessoa precisa decidir algo ou edita um item de uma tabela. Use o elemento nativo, com Esc para sair, e o modelo de `UpdateDialog.tsx`: título, conteúdo que rola e botões embaixo à direita, com o principal por último.
- **Aberto pelo Windows:** ao ligar o computador, o app vai direto para a bandeja, sem janela.
- **Fora da janela:** aviso do Windows, uma vez, sem som e só sem o jogo na frente. O que aconteceu durante a partida espera o jogador sair dela (`src/shared/updateNotice.ts`).
- **Quadro que abre sozinho:** nunca enquanto a pessoa escreve num campo ou tem outro quadro aberto. A faixa `.banner` avisa até lá.

## Instalador

- As telas são as padrão do Windows (NSIS), pintadas por `build/installer.nsh` com as cores deste guia. Botões e letra continuam os do Windows.
- As imagens saem de `build/installer/*.svg` por `node scripts/installer-images.mjs`. Mudou o ícone ou o nome, gere de novo.
- Atualizar pelo app não mostra tela nenhuma: quem avisa que o app vai fechar e voltar é o `UpdateDialog.tsx`.
- Só em português, como o app. O texto diz o que vai acontecer e o que fica guardado.

## Sobre o jogo

- Toda etiqueta tem o mesmo fundo escuro quase opaco. Só a cor do texto muda.
- Um preço por item, no canto de baixo à direita dele. A etiqueta nunca passa da largura do item: `StackLabel` diminui a letra.
- Quando outro atalho resolve o que a leitura de tela não sabe, a etiqueta mostra esse atalho em `--warn` ("Ctrl+D" na gema bruta), no lugar do "?".
- Nas recompensas do Ritual e dos Espólios de Guerra, item em dúvida mostra o menor valor possível com "+" no fim ("2 caos+"), em `--warn`. O atalho fica só na faixa de baixo.
- A melhor opção ganha ★ e contorno, só quando há mais de uma com preço.
- Quando a melhor não é clara (preços parecidos, faltando ou só médios, com "~"), nenhuma ganha ★, e uma faixa curta diz por quê.
- **Atalho que muda de função por um tempo** (ler as peças do personagem): uma faixa no alto fica na tela enquanto isso durar, diz o que o atalho faz agora e termina com Esc.
- As etiquetas não recebem cliques e somem sozinhas. Nada do app pode aparecer no print que ele mesmo lê.

## Movimento e teclado

- Animação só para mostrar mudança de estado, até 0,15 s.
- Tudo funciona pelo teclado, com o foco visível (`--brand-text`). Botão só com ícone leva `aria-label`.
- Atalho novo ou mudado também entra em `src/shared/commands.ts`.
- Campo de atalho é o componente `Hotkey`. Tecla solta (`single`) só para ação que não envia nada ao jogo, porque a tecla continua chegando a ele.

## Textos

- Português do Brasil, frases curtas, para quem joga e não programa. Fale com "você".
- Botão diz o que faz: "Atualizar agora", não "OK".
- Só a primeira letra em maiúscula: "Lucro por mapa".
- Nomes de moeda e de item como o jogo mostra.

## Ícone e imagens

Tudo é desenho próprio: o app é público e não pode usar arte do jogo nem da GGG na identidade. O ícone fica em `build/icon.svg` e, até 24 px, em `build/icon-small.svg`. Ícones de itens vêm do poe.ninja e só aparecem ao lado do item.

## Antes de entregar

- [ ] Usa as cores e classes que já existem
- [ ] Um só botão principal por tela
- [ ] Estados vazio, com muitos dados, com erro e parcial
- [ ] 1080 × 720 e 720 × 480, sem nada cortado
- [ ] Só com o teclado
- [ ] `npm test`, que inclui o contraste
- [ ] Uma linha no `CHANGELOG.md`, escrita para quem joga

## De onde vêm as regras

- Contraste e cor em jogos: [XAG 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) e [XAG 103](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103), da Microsoft. Os 7:1 das etiquetas são escolha nossa, acima do mínimo.
- Fundos: [tema escuro do Material](https://codelabs.developers.google.com/codelabs/design-material-darktheme/).
- Cor de destaque: [Blender HIG](https://developer.blender.org/docs/features/interface/human_interface_guidelines/color/).
- Tabelas: [Matthew Ström](https://mattstromawn.com/writing/tables/).
- Apagar: [Nielsen Norman Group](https://www.nngroup.com/articles/confirmation-dialog/) e [Primer](https://primer.style/product/scenario-patterns/delete), do GitHub.
- Configurações: [Microsoft](https://learn.microsoft.com/en-us/windows/uwp/app-settings/guidelines-for-app-settings).
