# Novidades

O aviso de atualização do app mostra este texto. Cada versão começa com `## x.y.z` e tem um item por linha: `- **Título.** Explicação`. Escreva para quem usa o app, sem termos de código.

## 0.45.0

- **Filtro de itens com o preço do dia.** Na aba nova, **Filtro de itens**, o app cria um filtro para o jogo que destaca no chão as moedas, runas, essências e outros itens de troca que mais valem hoje. São três faixas: 1 Divine, 5 Caos e 1 Caos ou mais.
- **Pilhas também contam.** Um orbe barato ganha destaque quando a pilha, junta, chega a uma dessas faixas.
- **O resto segue o NeverSink.** Equipamentos, mapas e únicos usam o filtro dele, que já vem no app. Você escolhe quanto esconder e a partir de que valor o item faz som.
- **Seus filtros não mudam.** O app só grava o arquivo Vaalet.filter, e só depois que você clica em Criar o filtro. Depois disso, ele se atualiza com os preços novos; dá para desligar. No jogo, recarregue o filtro para ver a mudança.

## 0.44.1

- **Crafting sem valor inflado.** A dica de crafting só mostra quanto o item poderia valer quando há 15 anúncios parecidos ou mais. Com menos, ela diz "poucos anúncios": na nossa medição, os valores de 1 Divine ou mais saíam altos demais em 7 de cada 10 desses casos.

## 0.44.0

- **A base conta no preço dos raros e mágicos.** Anel de Ouro, Amuleto Lunar, cintos com espaços de patuá, aljavas e armas com atributo fixo são comparados primeiro com a mesma base. Com menos de 5 iguais ou melhores, o app procura nas outras e avisa. Antes isso valia só para o Amuleto Solar.
- **Menos sugestões altas demais.** Quando há poucos anúncios parecidos, o mais barato deles agora conta, a não ser que esteja muito abaixo dos outros. Antes o app podia ignorá-lo e sugerir o preço de quem pede muito mais.

## 0.43.1

- **O espírito do Amuleto Solar conta no preço.** O app compara primeiro com outros Amuletos Solares, que sempre têm de 10 a 15 de espírito. Se houver menos de 5 iguais ou melhores, procura nas outras bases, e a etiqueta diz quantos eram Amuleto Solar.
- **Itens com muitos mods voltam a ter preço.** O site recusa buscas com atributos demais, e o Ctrl+D mostrava um erro. Agora o app tira os que menos pesam, busca de novo e avisa.

## 0.43.0

- **Essências na dica de crafting.** No Ctrl+D de itens raros e mágicos, a seção Crafting agora também diz quanto custa cada essência que serve no item e até quanto ele poderia valer. A resposta continua sendo "não compensa" ou "sem garantia". Para ver, ligue "Mostrar a dica de crafting" nas Configurações.
- **O risco aparece junto.** As essências perfeitas e corrompidas tiram um mod do item ao acaso. A etiqueta mostra quantos dos mods que podem sair fazem o preço dele.
- **Itens cheios também.** Com 3 prefixos e 3 sufixos não cabe mais orb, mas o app avalia as essências que trocam um mod.
- **Etiqueta comprida não sai mais cortada.** Quando há muito a mostrar, ela encolhe até caber.

## 0.42.4

- **Valor mínimo no lugar do atalho.** No Ritual e nos Espólios de Guerra, a recompensa que o app não consegue identificar com certeza agora mostra o menor valor que ela pode ter, com um **+** no fim. Dois Chaos Orbs com moldura mostram cerca de **2 caos+**: valem isso se forem comuns, e bem mais se forem Greater ou Perfect. A faixa de baixo lembra qual atalho tira a dúvida.

## 0.42.3

- **Recompensas com moldura no Ritual.** As que têm moldura dourada e um selo no canto ficavam sem preço, mesmo valendo várias divines, como o Omen of Dextral Annulment e o Omen of Whittling. Agora o app lê o que está por baixo.
- **Omen of Dextral Erasure com "?".** O app confundia a cor dele com a de outro presságio. Agora ele aparece com o preço.
- **A ★ só aparece com tudo avaliado.** No Ritual e nos Espólios de Guerra, se falta o preço de alguma recompensa, ou se um preço médio (**~**) chega perto do maior, nenhuma ganha a estrela, e a faixa pede para conferir com Ctrl+D.
- **"Ctrl+D" no lugar do "?".** Nas recompensas, o que o app não consegue decidir mostra o atalho que resolve. Um Chaos Orb com moldura é um caso: o selo cobre o numeral que diz se ele é o Perfect.

## 0.42.2

- **Menos avisos de "mod não reconhecido".** Em itens únicos, o aviso só aparece quando o mod pode mudar o preço. O Navio Naufragado, por exemplo, tem um mod igual em todas as cópias, e o aviso confundia.
- **Mais atributos de únicos no preço.** Espaços de patuá do Pragmatismo, dano evitado por deflexão do Passo de Atziri, tempo de conjuração do Mandato de Doedre e outros agora entram na comparação.
- **Custo de mana reduzido.** O app buscava itens com redução igual ou menor que a do seu. Agora busca igual ou maior.

## 0.42.1

- **Preço médio não ganha mais a estrela.** No Ritual e nos Espólios de Guerra, um único com **~** mostra a média de todos, e o seu pode valer bem menos. Se ele for o mais caro, nenhum item leva a estrela, e uma faixa pede para conferir com Ctrl+D antes de escolher.
- **Atributos que podem ser negativos.** O Ctrl+D ignorava as resistências da Aposta de Ventor e outros atributos que vão de negativo a positivo. Agora eles entram no preço.

## 0.42.0

- **Aba do Ritual do baú.** O Ctrl+Shift+D agora mostra o valor de cada pilha e o total da aba do Ritual: os presságios e, no alto, An Audience with the King, Head of the King e Call of the Shadows.
- **Leitura mais rápida.** O app leva menos tempo para reconhecer qual aba especial do baú está aberta.

## 0.41.0

- **Aviso de atualização durante o uso.** O app agora procura versão nova a cada 3 horas enquanto está aberto. Se achar uma no meio da partida, espera você sair do jogo para mostrar o aviso do Windows, sem som e sem trocar de janela.
- **Sem interromper o que você faz no app.** Se você estiver escrevendo num campo, as novidades esperam você terminar, e uma faixa no alto mostra que a versão está pronta.

## 0.40.3

- **Poço das Almas sem preço inflado.** Com só 3 anúncios de itens mais fracos que o seu, o app mostrava o preço do meio e podia dar a ★ por causa dele. Agora ele exige 10 anúncios nessa comparação e, sem isso, avisa que há poucos.
- **Dano elemental nas armas do Poço.** Uma opção como "Adiciona de 3 a 70 de dano elétrico" agora aumenta o DPS usado na busca. Antes ela era avaliada como se não mudasse nada.

## 0.40.2

- **Amuletos, anéis e joias sem preço.** Com o jogo em português, itens com armadura, evasão ou dano físico aumentados podiam responder "Nenhum anúncio parecido", mesmo com milhares à venda. O app procurava um atributo que só existe em armas e armaduras.

## 0.40.1

- **Mapa perdido mais visível.** No histórico, o mapa perdido agora tem um selo vermelho com uma caveira ao lado do nome, no lugar do texto cinza.

## 0.40.0

- **Tecla para esconder os preços.** Em Configurações, no grupo Atalhos, escolha uma tecla que some com os preços na hora, como o Esc. Pode ser uma tecla só, como uma letra ou o espaço. Vem sem tecla.
- **Esconder no meio da leitura.** Se você esconder os preços enquanto o app ainda lê a tela ou busca o item, eles não aparecem mais depois.

## 0.39.1

- **Combinações da Expedição completas.** O Ctrl+Shift+D deixava algumas opções sem preço, como Chaos Orb, Regal Orb e Blazing Flux. Agora ele lê todas as opções da lista, onde quer que o mouse esteja.
- **Quantidade certa.** Uma única Lesser Robust Rune podia ser lida como 17 e ganhar a estrela de melhor opção por engano.
- **Aviso de "sem preço" em inglês.** Com o jogo em inglês, um item reconhecido que não tem preço agora mostra "sem preço", como já acontecia em português.

## 0.39.0

- **Link nos custos do lote.** Clique no ícone de corrente ao lado de um custo e cole o endereço de uma página, como a busca no trade em que você comprou as tabuletas. Depois é só clicar em "Abrir" para voltar a ela no navegador. Duplicar o lote leva os links junto.
- **Remover pede confirmação.** O ✕ de um custo, de um comando de chat, de uma busca no baú ou de uma habilidade do anel agora pergunta antes de remover. A pergunta também diz o que muda, aqui e ao apagar um mapa, um lote ou o histórico.

## 0.38.0

- **Aba do Delirium.** O Ctrl+Shift+D agora mostra o valor de cada pilha e o total da aba do Delirium do baú, com o jogo em português ou em inglês.
- **Kulemak's Invitation no total.** O brilho do desenho do convite parecia um número, e ele podia ficar fora da soma do inventário.
- **Itens de desenho parecido.** Preserved Rib, Gnawed Rib e outros itens quase iguais agora são reconhecidos com mais folga, e a quantidade deles também.

## 0.37.0

- **Editar mapas do histórico.** Clique no nome de um mapa para dar um nome a ele, trocar de lote ou apagar. Marque vários para editar todos de uma vez.
- **Custo só do que o mapa gastou.** Um mapa que não usa tabuletas, como um de Grand Expedition, não precisa mais pagar por elas: desligue esse custo no mapa. O custo e o lucro médios do lote acompanham.
- **Criar lote com confirmação.** O lote novo só é criado quando você clica em "Criar lote"; antes disso, dá para cancelar.
- **Mapa perdido.** Morreu e não deu para voltar? Marque o mapa como perdido, e o custo dele entra na média mesmo sem lucro medido.
- **Ganho extra.** Some ao mapa o que o app não vê, como um raro que você vendeu, ou desconte um gasto só dele.

## 0.36.0

- **Preço das gemas brutas na leitura de tela.** O Ctrl+Shift+D agora lê o nível no canto da gema e mostra o preço dela. A gema também entra no total do inventário e no lucro por mapa.
- **Sem palpite no nível.** Se o app não tiver certeza do nível, a gema mostra "Ctrl+D" no lugar do "?": ponha o mouse sobre ela e use esse atalho.

## 0.35.0

- **Buscar melhoria.** Com o mouse sobre um equipamento raro ou mágico, aperte Ctrl+Alt+D e escolha Melhoria. Marque o que quer manter, acrescente o que falta e diga até quanto quer investir. O app busca no trade e mostra, em cada anúncio, o que você ganha e o que perde na troca.
- **Quando nada tem tudo.** O app mostra os itens a que falta só um dos atributos pedidos, para você ver o que está travando a busca.
- **Resistência dupla no preço.** Um atributo que dá duas resistências de uma vez, como elétrica e caos, agora entra nos totais, como no site de trade.

## 0.34.0

- **Ídolos em Aprimoramentos.** A aba voltou a mostrar os preços: o jogo abriu um espaço para o Bat Idol e mudou os outros de lugar. Fox Idol e Idol of Eramir também entram na soma.
- **Itens que apareciam com "?".** Ancient Rune of the Titan, Ancient Rune of Mechanism e Soul Core of Vizoma agora têm preço.
- **Quantidades que o app não lia.** Um detalhe do desenho do item, como um graveto do Omen of the Sovereign, podia atrapalhar a leitura do número.

## 0.33.0

- **Abrir na inicialização.** O Vaalet agora abre junto com o Windows e fica ao lado do relógio, sem mostrar a janela. Já vem ligado. Para desligar, vá em Configurações, no grupo Geral.

## 0.32.0

- **Melhor escolha no Poço das Almas.** Com as três opções na tela, ponha o mouse sobre o item e aperte Ctrl+D. O app mostra quanto o item valeria com cada uma e marca a melhor com ★.
- **Sem palpite.** Quando os preços são parecidos, ou faltam anúncios de itens como o seu, o app avisa em vez de apontar uma opção.

## 0.31.0

- **Preço das tábuas.** O Ctrl+D agora conta quantos usos ainda restam e compara a sua tábua com outras que têm os mesmos usos ou mais.
- **Tábuas brancas.** O preço vem do site de trade, com o tipo da tábua e os usos que restam. Antes podia sair o preço médio de uma tábua rara ou mágica.
- **Atributos que o app ignorava nas tábuas.** Ouro no mapa, baús raros, monstros rúnicos raros, névoa do Delírio mais lenta e os atributos da Wraeclast Sitiada agora entram na conta, em português e em inglês.
- **Tábuas nas leituras de tela.** O preço aparece com **~**, porque o desenho não mostra os atributos nem os usos. Confira com Ctrl+D antes de vender.

## 0.30.1

- **Presságios parecidos no Ritual.** Omen of Resurgence, Omen of Amelioration e os outros que só mudam de cor agora aparecem com preço, no lugar do "?".
- **Recompensas em cinza no Ritual.** Armas e armaduras únicas que o jogo mostra apagadas têm mais chance de serem reconhecidas.

## 0.30.0

- **Atualização sem instalador na tela.** Ao clicar em "Atualizar agora", o Vaalet fecha, se atualiza e abre de novo sozinho.
- **Instalador com a cara do Vaalet.** Quem instala pela primeira vez, ou desinstala, vê as cores, o ícone e os textos do app.

## 0.29.0

- **Lotes de mapas.** Junte os mapas feitos com o mesmo setup de tabuletas e compare um setup com outro. Cada lote mostra o lucro médio por mapa e por hora, o tempo médio e quanto a média depende de um único drop de sorte.
- **Custo descontado do lucro.** Diga quanto gastou, em Divine, Caos, Exalted ou outra moeda, e quantos mapas a compra dura. O app divide o custo entre os mapas.
- **Entrada automática no lote.** Escolha o lote uma vez e os próximos mapas entram nele. Dá para mudar o lote de qualquer mapa no histórico.
- **Lucro antigo mais fiel.** O histórico passa a usar o valor em Divine do dia do mapa, porque o Exalted muda de preço durante a liga.

## 0.28.0

- **Preços mais fáceis de ler no jogo.** Todas as etiquetas têm o mesmo fundo escuro, com letra maior e uma cor para cada moeda. A melhor recompensa ganha uma estrela.
- **Janela reorganizada.** Menu com ícones, opções agrupadas e explicações longas que só abrem quando você clica.
- **Alcance de qualquer habilidade.** A aba Radiance virou Alcance e desenha até 8 anéis, cada um com nome, raio e cor. O ajuste que você já fez continua valendo.
- **Abas do baú com poucas pilhas.** Abismo, Essências, Expedição e Aprimoramentos às vezes não mostravam nenhum valor, dependendo de quais espaços estavam ocupados. Agora aparecem, com o jogo em português ou em inglês.
- **Preço de itens raros bons.** As runas de nível e as que liberam mods agora contam, e um item forte em tudo é comparado com outros que têm os mesmos mods. Antes ele podia sair por uma fração do valor.
- **Preço das joias com mods sorteados.** O Pale Sovereign's Demand agora é avaliado pelas afinidades que tem, e não pelo preço médio.
- **Precisão e velocidade de ataque em luvas.** O app procurava esses atributos do jeito errado e não achava itens parecidos.
- **Aviso de versão nova.** O app mostra o que mudou e deixa você atualizar na hora ou adiar.

## 0.27.0

- **Visual e ícone novos.** Uma etiqueta de preço com gravata-borboleta no lugar do ícone antigo.

## 0.26.0

- **Atualização sem token.** O app não pede mais nada do GitHub para se atualizar.
- **Dica de crafting desligada por padrão.** Quem quiser usar liga em Configurações.
