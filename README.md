# Vaalet

Overlay de preços para **Path of Exile 2**, com preços do [poe.ninja](https://poe.ninja/poe2/economy) guardados num cache local. Não é afiliado nem endossado pela Grinding Gear Games.

## Comandos

| Comando | O que faz |
| --- | --- |
| **Ctrl+D** | Preço do item sob o mouse e, nos raros e mágicos, a dica de crafting, se ela estiver ligada. No Poço das Almas, o preço dele com cada uma das três opções |
| **Ctrl+Alt+D** | Janela para escolher os atributos que contam no preço do item sob o mouse e ver os anúncios |
| **Ctrl+Shift+D** | Preços de tudo que está aberto: inventário, Espólios de Guerra, Ritual, baú (abas de moedas, de essências, do Abismo, da Expedição, do Delirium, do Ritual, de aprimoramentos ou comum) ou tela de escolha |
| **Ctrl+Shift+M** | Começa um mapa ou, se já há um em andamento, encerra e mostra o lucro. Com o inventário aberto |
| **Esc** | Esconde os preços (dá para escolher mais uma tecla em Configurações) |
| **F5** | Envia `/hideout` no chat |
| **Ctrl+Alt+F** | Procura no baú itens iguais ao que está sob o mouse |
| **Ctrl+Alt+B** | Abre o item sob o mouse no poe2db |
| **F6** | Mostra ou esconde os anéis com o alcance das habilidades |
| **Alt+F6** | Tira um print e abre o ajuste do tamanho do anel |

A lista completa, com as letras que você configurou, fica na aba **Comandos** da janela do app e em "Ver comandos e atalhos" no menu da bandeja. Ao criar ou mudar um comando, atualize também `src/shared/commands.ts`.

### Atalhos que você monta

Na aba **Atalhos** dá para ligar uma tecla (F1 a F12, ou Ctrl ou Alt com letra ou número) a:

- um **comando de chat**, como `/hideout`, `/exit` ou `/remaining`: o app abre o chat, cola o texto e envia;
- uma **busca no baú** ou no vendedor aberto;
- uma ação com o **item sob o mouse**: procurar iguais no baú, abrir no poe2db (nos raros, mágicos e brancos, a lista de mods da categoria) ou na wiki.

Só funcionam com a janela do Path of Exile 2 na frente (`src/main/foreground.ts`), para não digitar em outro programa. A tecla também chega ao jogo, então evite uma que ele já use. As regras ficam em `src/shared/quick.ts`. A ideia e as páginas do poe2db por categoria vieram do [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) (licença MIT).

O build confere isso no Windows com `--quick-selftest`: uma janela com o título do jogo recebe as teclas de verdade, e com outro título não pode receber nada.

### Em que moeda o valor aparece

Em Divine; se não chega a 1 Divine, em Caos; se não chega a 1 Caos, em Exalted. A conta usa a cotação da última coleta do poe.ninja, e o Caos é pulado se um dia valer menos que 1 Exalted. A "Venda sugerida" é sempre um número inteiro e só passa para a moeda maior a partir de 2 unidades, para o arredondamento não comer o valor (1,4 Divine sai como "36 caos"). A regra fica em `src/shared/money.ts`.

### Visual

As regras de cores, letras, componentes e textos, com a fonte de cada uma, estão no [guia de design](docs/DESIGN.md). Toda função nova segue esse guia. A fonte do app é a [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), com licença OFL em `src/renderer/src/fonts/OFL.txt`.

## Estado atual: fase 2 (preço com Ctrl+D)

Com o jogo aberto em **modo janela sem bordas**, passe o mouse sobre um item e aperte **Ctrl+D**. O app envia um Ctrl+C ao jogo, lê o texto do item, devolve a sua área de transferência como estava e mostra o preço ao lado do mouse:

- moedas, runas, fragmentos, gemas e itens de Ritual, Expedition, Delirium etc.: preço por unidade e total da pilha;
- **únicos, raros e mágicos**: preço pelos atributos do item, no site de trade (ver abaixo);
- gemas de habilidade e de reforço: o poe.ninja só tem as não lapidadas e as de linhagem, então o app busca no trade a mesma gema, no **mesmo nível**, com a qualidade dela ou mais. Soquetes extras não entram na comparação.

#### Como sai o preço de únicos e raros

O preço médio de um único engana: em 24/12/2026 o Radiant Grief saía por 2 Exalted com a habilidade no nível 18 e por 27 Divine no nível 20. Por isso o app procura os anúncios **iguais ou melhores que o seu em cada atributo** e sugere o segundo mais barato deles. Se o segundo custa mais de 1,5 vez o primeiro, sugere o primeiro: ninguém paga mais com ele à venda.

- **Únicos:** cada rolagem, o nível da habilidade concedida, os encantamentos e soquetes extras da corrupção, sempre no mesmo estado (corrompido ou não).
- **Raros e mágicos:** a mesma categoria de item (não só a mesma base), DPS da arma, defesas da peça com 20% de qualidade, vida total, resistência elemental total e os outros mods. Mana, atributos, precisão, atordoamento e parecidos pesam menos: contam, mas basta o outro item ter 60% deles. Só saem da busca na comparação mais folgada, e a etiqueta avisa.
- **Implícitos de raros e mágicos** contam quando entram num total (vida, resistências, atributos, mana). Os outros (raridade do Anel de Ouro, espírito do Amuleto Solar, espaços de patuá…) fazem a primeira comparação ser só com a mesma base; com menos de 5 anúncios, a busca abre para as outras (`baseCounts`, em `src/shared/itemFeatures.ts`).
- **Venda sugerida de raros e mágicos:** com menos de 15 anúncios, o mais barato só é descartado como isca se custar menos de um quarto do seguinte (com mais, menos da metade). A regra saiu de 126 raros que sumiram do trade: em 31/12/2026, junto com a regra da base, os preços chegaram mais perto do último preço pedido em 38, ficaram iguais em 81 e mais longe em 7.
- **Busca recusada por excesso de filtros:** sem login, o trade recusa a busca acima de um certo custo. Cada filtro pesa 1 e cada grupo de stats com o mesmo texto (espírito, crítico) pesa 4; acima de 10, recusa (medido em 31/12/2026). O app tira os atributos que menos pesam, busca de novo e avisa quais saíram (`lighten`).
- **Bases brancas:** a mesma base, com nível do item igual ou maior (até 82, ou 81 em varinhas e cajados, porque acima disso não há mods melhores). Qualidade acima de 20% e soquetes acima do normal também contam.
- **Tábuas (Precursor Tablets):** a mesma base, os mods e os **usos restantes**, que nunca são afrouxados. As brancas também vão para o trade, porque a tabela do poe.ninja não separa os usos. Alguns mods o trade só escreve no singular; o plural que o jogo usa está em `GAME_TEXTS`, em `src/shared/tradeData.ts`.
- **Mod não reconhecido:** nos únicos, a etiqueta só avisa quando o mod pode mudar o preço. Um mod sem faixa de rolagem é igual em todas as cópias (O Navio Naufragado: "Dano físico dos inimigos… é Azarado", que o trade lista como "Sortudo"). Singular e plural contam como o mesmo mod.
- Com menos de 3 anúncios assim, a busca aceita itens um pouco piores e depois bem piores, usa a mediana deles e marca o valor como **mínimo**. O nível da habilidade e a corrupção nunca são afrouxados.
- Runas entram na primeira comparação (nos únicos, só as que dão nível ou liberam mods). Se faltarem anúncios, saem da busca e a etiqueta diz quais são: elas valem à parte.
- Antes de aceitar que falte um mod, a busca de raros tenta itens com todos os mods e valores até 40% menores.
- Únicos com mods sorteados (Pale Sovereign's Demand): a combinação exata raramente está à venda, então o app busca cada grupo de mods e usa o mais caro. Isso costuma gastar 4 buscas do limite do trade.
- São até 3 comparações por aperto (o dobro de buscas quando há milhares de anúncios, porque aí só os do último dia vêm na ordem certa). O mesmo item fica guardado por 10 minutos.
- Sem resposta do trade, um único mostra o preço médio da tabela, com esse aviso. Nas leituras de tela (Ctrl+Shift+D) os únicos e as tábuas aparecem com **~**, que é essa média.

#### Ajustar a busca (Ctrl+Alt+D)

Abre já na comparação que deu resultado no Ctrl+D: se foi preciso afrouxar, os mínimos aparecem mais baixos e uma linha avisa. É a mesma busca, então abrir logo depois do Ctrl+D não gasta outra. Dali dá para marcar e desmarcar atributos, mudar mínimo e máximo, deixar faltar um dos marcados, exigir a mesma base, ignorar a corrupção e abrir a busca no site. A lista mostra os mais baratos, um por vendedor. O app só busca de novo quando você clica em Buscar, e uma busca repetida em 10 minutos não gasta outra. A ideia veio do [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) (licença MIT); nenhum código dele foi copiado. As regras ficam em `src/shared/adjust.ts`.

`npx tsx scripts/pricing-backtest.mts unicos` (ou `unicos2`, `armas`, `conjurador`, `armaduras`, `acessorios`) compara a sugestão com o preço pedido em anúncios reais. `npx tsx scripts/site-check.mts grief` (ou `unicos`, `armaduras`, `armas`, `brancos`) compara o app com uma busca do site montada à parte, com itens em português.

Com o cliente em português, os nomes copiados são traduzidos para inglês com os dados oficiais do trade (baixados 1x por dia) antes de buscar no poe.ninja. O app respeita os limites de busca que a GGG informa nos headers e avisa quando precisa esperar.

A etiqueta some depois de alguns segundos, ao afastar o mouse ou com Esc. A letra do atalho e o tempo na tela mudam em Configurações. Funciona com o cliente em inglês ou em português (com nomes de itens em inglês).

### Quanto valem as abas de moedas, de essências, do Abismo, da Expedição, do Delirium, do Ritual e de aprimoramentos do baú

Abra a aba de moedas, a de essências, a do Abismo, a da Expedição, a do Delirium, a do Ritual ou uma das cinco sub-abas de Aprimoramentos do baú e aperte **Ctrl+Shift+D** (o mesmo atalho das telas de escolha; o app reconhece a aba sozinho). Um print por aperto mostra o valor de cada pilha e o total da aba.

- Os espaços fixos são identificados pela posição; os livres (14 na de moedas e 4 na de essências), comparando o desenho com os ícones do poe.ninja (baixados uma vez, na primeira vez que o app abre).
- Pilha com quantidade ilegível, item não reconhecido ou sem preço fica **fora** da soma, e o total aparece como "parcial" com o motivo.
- Dois pares de runas antigas têm desenho idêntico e posição ainda não confirmada (Blades e Dueling, Mechanism e the Titan): elas aparecem com "?" e ficam fora da soma.
- Pilhas que o jogo mostra em milhares ("36K") entram na soma com o valor arredondado, marcado com "~".
- Uma sub-aba sem nenhum item não mostra nada.
- As outras abas especiais (Fragmentos e Breach) ainda não são lidas: o app não mostra valores nelas.
- A descrição de um item aberta por cima da aba encobre espaços: deixe o mouse fora dos itens.
- `npx tsx scripts/stash-glyphs.mts` refaz os modelos dos algarismos a partir de `test/fixtures/aba-moedas-pt.png`.

### Gemas nas telas de escolha

Em "Combinações de Formas Rúnicas", **Ctrl+Shift+D** lê também as linhas de gema. O preço vem do trade, no nível escrito na linha, com **até 4 buscas por aperto**: primeiro as gemas mais perto do mouse, e as outras mostram "aperte de novo". Cada preço vale por 30 minutos. "Habilidade: X", sem nível, aparece como "depende do nível", e a melhor opção só é destacada quando nenhuma gema está esperando busca.

### Inventário, Ritual e lucro por mapa

O mesmo **Ctrl+Shift+D**, com o mouse fora dos itens:

- **Inventário aberto:** valor de cada item reconhecido e o total embaixo da grade.
- **Espólios de Guerra:** valor de cada item e uma ★ no mais valioso.
- **Aba comum do baú (12×12):** valor de cada item reconhecido e o total.
- **Recompensas do Ritual:** valor de cada recompensa e uma ★ na mais valiosa (o custo em tributo não entra na conta).
- **Preço com +:** é o menor valor possível de uma recompensa que o app não identificou com certeza, como um Chaos Orb com moldura, que pode ser o Greater ou o Perfect.
- **Preço com ~:** é a média do poe.ninja para o único ou a tábua, sem olhar os atributos. Se a recompensa mais cara é uma dessas (ou uma dessas chega à metade dela), ou se falta o preço de alguma, nenhuma ganha ★ e uma faixa pede para conferir com **Ctrl+D**.

Os itens são reconhecidos comparando o desenho com os ícones do poe.ninja. Raros, mágicos e bases não têm preço de tabela e ficam sem etiqueta: use **Ctrl+D** neles. Um item sem quantidade legível, ou com desenho quase igual ao de outro (algumas runas e chaves), aparece com "?" e fica fora da soma. As gemas brutas têm o mesmo desenho em todos os níveis, e o app lê o numeral romano do canto; sem certeza do nível, a etiqueta mostra **Ctrl+D** e a gema fica fora da soma. Orbes comuns, Greater e Perfect têm o mesmo desenho e são separados pelo numeral (II, III) no canto.

Para medir o lucro, abra o inventário e aperte **Ctrl+Shift+M** ao começar o mapa. No fim, antes de guardar os itens no baú, abra o inventário e aperte **Ctrl+Shift+M** de novo: o mapa é encerrado e o lucro aparece. No meio do mapa, **Ctrl+Shift+D** mostra o lucro até ali sem encerrar. Um mapa aberto há mais de 3 horas é deixado de lado, e o aperto começa outro. O histórico fica na aba "Lucro por mapa" da janela do app, e vale a leitura de maior lucro de cada mapa. O que você guardar no baú ou vender no meio do mapa não é contado. A letra muda em Configurações.

#### Lotes de mapas

Um lote junta os mapas feitos com o mesmo setup, para comparar setups. As contas ficam em `src/shared/mapBatch.ts`:

- **Entrada:** o lote escolhido na aba recebe os próximos mapas, e o lote de cada mapa pode ser trocado no histórico.
- **Custo:** cada compra tem valor, moeda e quantos mapas dura. O custo por mapa é a soma de valor ÷ duração, então a média está certa também no meio do lote. Passar da duração conta como comprar de novo.
- **Link:** cada custo pode guardar o endereço de uma página, como a busca no trade. Só http e https, e quem abre é o navegador.
- **Cotação:** a do dia em que o custo foi digitado, guardada em Divine. O ganho de cada mapa também vale o que deu em Divine no dia, para o preço do Exalted não distorcer a comparação entre lotes de dias diferentes.
- **Exceções por mapa:** cada mapa guarda os custos do lote que não gastou (um de Grand Expedition ou um mapa único pode não usar as tabuletas). O app não adivinha: quem joga desliga o custo em um mapa ou em vários marcados.
- **Edição:** nome, lote, perdido, ganho ou gasto extra e apagar. Um mapa perdido sem leitura conta como ganho zero, com o custo.
- **Médias:** entram mapas com lucro medido ou digitado e os perdidos. A média sem o melhor mapa mostra se o resultado depende de um drop só, e com menos de 10 mapas o app avisa que ela ainda muda muito.
- Mapas sem lote ficam até os 200 mais novos; os de um lote ficam até ele ser apagado.

### Anéis de alcance

**F6** liga e desliga os anéis no chão em volta do personagem, um para cada habilidade ligada na aba **Alcance** (até 8). Servem para habilidades centradas no personagem. O app não lê a posição nem o equipamento: o nome, o raio e os aumentos de área são informados pelo jogador, e o ajuste do tamanho vale para todas. Como os aumentos são de área, o raio cresce pela raiz quadrada deles.

O tamanho de 1 metro na tela é uma estimativa até o ajuste ser feito. Com o inventário aberto, segure Alt e passe o mouse na palavra Presença, na descrição de um item: o jogo mostra um círculo de 4 m. Aperte **Alt+F6** e, sobre o print, faça o anel amarelo coincidir com ele. A inclinação da câmera e a perspectiva saíram das juntas do piso em prints 1920×1080 (`src/shared/ring.ts`).

Os anéis somem quando o jogo não está na frente e durante os prints das leituras de preço, para não atrapalhar o reconhecimento.

### Poço das Almas

Com as três opções na tela e o mouse sobre o item, **Ctrl+D** copia o item, tira um print e lê as opções. O app monta o item com cada uma e busca no trade itens iguais ou melhores. As três passam sempre pela mesma comparação: se faltam 3 anúncios para alguma, todas são refeitas com itens até 25% e depois até 40% mais fracos, e os preços saem com **~**. Aí são precisos 10 anúncios: com poucos, um preço pedido sozinho decide tudo.

A ★ só aparece quando as três têm preço e a melhor passa a segunda em pelo menos 30%. As regras ficam em `src/shared/well.ts`, a leitura da janela em `src/shared/wellScreen.ts`, e `npx tsx scripts/well-check.mts` testa com preços reais.

### Potencial de crafting

Vem desligado: ligue **Mostrar a dica de crafting** nas Configurações. Desligado, o app também não faz as buscas dele.

Nos raros e mágicos, a etiqueta do **Ctrl+D** ganha uma seção **Crafting** logo depois do preço. Ela avalia pôr **mais um mod** nele, com Exalted (raro) ou Regal (mágico), comum, maior e perfeito, com ou sem o presságio que escolhe o lado. A resposta é uma de duas:

- **Não compensa:** nem na conta otimista o ganho paga o orb. A conta otimista dobra o ganho e trata qualquer mod útil como bom, porque o preço dos raros costuma sair abaixo do real.
- **Sem garantia:** todo o resto. O app nunca diz que vale a pena, porque o preço do item pronto ainda erra demais para isso.

O valor de cada mod sai de uma busca no trade pelo item como ficaria com ele, e só conta com 3 anúncios ou mais. Para a etiqueta mostrar esse valor são precisos 15: na medição de 31/12/2026, com menos que isso, 73% dos preços de 1 Divine ou mais saíram mais de 20% acima do último pedido (com 15 ou mais, 29%). O app nunca diz "vale tentar". São até 5 mods por item: os 3 que mais saem e os 2 mais raros. Essas buscas param se a etiqueta fechar e usam só 3/4 do limite do trade, para sobrar para o próximo Ctrl+D. Não entram: trocar mods com orbs, dessecração e itens brancos.

Depois dos orbs vêm as **Essências**, com as mesmas duas respostas:

- **Mágico:** as menores, comuns e maiores transformam o item em raro e garantem um mod, sem tirar nada. O app avalia a mais forte de cada atributo e só reprova se nem a mais barata dele se paga.
- **Raro:** as perfeitas e corrompidas garantem um mod, mas tiram outro ao acaso (do mesmo lado, se ele estiver cheio). O valor mostrado é o do melhor caso, com "até", e a etiqueta diz quantos dos mods que podem sair fazem o preço. Servem também no item cheio.

Se os anúncios pedirem mais de 5 vezes o que o item vale somado à essência, a etiqueta mostra "preço incerto" no lugar do valor: o mod é garantido, e se o ganho fosse real todos fariam o mesmo.

São até 2 essências por item, ou 3 quando nenhum orb serve, das mais caras às mais baratas, com uma busca para cada uma. Os mods que elas garantem ficam em `src/shared/essences.json`, tirado do poe2db por `npx tsx scripts/essences.mts`. O app não repete família de mod que o item já tem nem usa essência de nível maior que o do item. Presságios de cristalização e ligas (alloys) ficam de fora.

As chances ficam em `src/shared/craftMods.json`, tirado do poe2db e do Craft of Exile por `npx tsx scripts/craft-mods.mts`: rode de novo a cada patch grande. São estimativas da comunidade, porque a GGG não publica os pesos. Espadas, machados, garras, manguais e escudos ainda não têm peso no poe2db: neles o script usa o do Craft of Exile. `scripts/craft-check.mts` passa itens reais do trade pela conta.

### Filtro de itens

A aba **Filtro de itens** grava o `Vaalet.filter` em `Documentos\My Games\Path of Exile 2`, a pasta de filtros do jogo. As regras ficam em `src/shared/lootFilter.ts` e a gravação em `src/main/lootFilter.ts`:

- **Ordem:** o jogo usa a primeira regra que serve, então as do preço vêm antes e o [filtro do NeverSink](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) (licença MIT) vem inteiro depois.
- **Faixas:** 1 Divine, 5 Caos e 1 Caos ou mais, por unidade ou pela pilha. O que o NeverSink destaca e hoje vale menos de 1 Caos perde o destaque.
- **Nomes:** só entram os que o filtro do NeverSink cita, porque um nome desconhecido faz o jogo recusar o arquivo todo. Itens com menos de 3 Divine negociados ficam com a regra dele.
- **Únicos, equipamentos e gemas brutas** seguem o NeverSink: o filtro não vê qual é o único, só a base.
- **Gravação:** só cria com o clique. Depois, regrava a cada coleta (dá para desligar) e nunca toca em outro arquivo, nem num `Vaalet.filter` que não foi o app que fez.

Os filtros em `resources/filters` são a versão 1.0.3b do NeverSink (níveis 0, 2, 4 e 6). Troque-os pelos novos a cada liga. `npx tsx scripts/loot-filter.mts` mostra as faixas com os preços de agora.

### Abrir na inicialização

O app abre junto com o Windows e fica na bandeja, sem mostrar a janela. Vem ligado; desligue em **Abrir na inicialização**, nas Configurações. Se você desligar o Vaalet no Gerenciador de Tarefas, o app respeita e mostra a opção desligada.

### Checar atualizações

O app procura versões novas ao abrir e a cada 3 horas, baixa em segundo plano e avisa que tem versão nova, com o que mudou desde a versão instalada. Dá para atualizar na hora ou adiar para o dia seguinte; nada é instalado sem o clique. Ao atualizar, o app fecha, instala sem mostrar o instalador e abre de novo. Fora da janela, o aviso vem pelo Windows, sem som, e nunca durante o jogo: ele espera o jogador sair da partida. Não precisa de conta nem de token do GitHub: ele lê as releases públicas deste repositório.

O texto do aviso sai do `CHANGELOG.md`: a cada versão, escreva as novidades nele ao subir o número no `package.json` (um teste confere).

## Fase 1 (módulo de preços)

- Baixa do poe.ninja a liga atual e os preços de todas as categorias do PoE2 (moedas, fragmentos, runas, essências, gemas, Ritual, Expedition, Delirium, Breach, únicos etc.).
- Usa ETag (requisição condicional) e cache em disco por URL, como o poe.ninja pede.
- Monta um **JSON único** (`prices.json`) com nome, categoria, ícone e preço em Exalted e Divine de cada item.
- Atualiza sozinho a cada 30 min (mínimo) e **funciona offline** com o último cache.
- Se uma categoria falhar, mantém os preços anteriores dela e avisa.
- Janela com a tabela de preços (busca pelo nome em português ou inglês, filtro por categoria, ordenação) e ícone na bandeja do Windows.



### Onde ficam os dados

`%APPDATA%\Vaalet\`

Até a v0.16.0 o app se chamava "PoE2 Trade Overlay". Ao abrir com o nome novo, ele copia os dados da pasta antiga (`%APPDATA%\PoE2 Trade Overlay\`) e não apaga nada nela.

- `prices\prices.json`: o JSON único com todos os preços.
- `prices\http-cache\`: respostas do poe.ninja com ETag.
- `maps.json`: histórico de lucro por mapa e os lotes.
- `settings.json`: liga, intervalo de atualização e contato opcional do User-Agent.

## Como instalar (sem instalar ferramentas de desenvolvimento)

1. Abra a [última versão](https://github.com/matheus2-andrade/poe-2-trade-overlay/releases/latest) e baixe o `Vaalet-Setup-….exe`.
2. Rode o arquivo. As próximas versões chegam pelo próprio app.

O Windows pode mostrar o aviso do SmartScreen porque o instalador não é assinado: clique em "Mais informações" e "Executar assim mesmo".

## Desenvolvimento

Todo o build roda no GitHub Actions, num Windows na nuvem. O instalador de um pull request fica 3 dias como artefato **Vaalet-Setup** na aba Actions. Depois do merge na `main`, ele vai para uma release com o número da versão: para publicar outra, suba o `version` do `package.json`.

```bash
npm ci
npm run dev          # abre o app em modo desenvolvimento
npm test             # testes do módulo de preços
npm run typecheck
npm run prices:cli -- "Divine Orb" "Mirror of Kalandra"   # fase 0: imprime preços no terminal
npm run dist:win     # gera o instalador (no CI roda em windows-latest)
```

## Regras da GGG seguidas

- Cada atalho faz uma ação só no jogo: uma mensagem ou uma busca por aperto, nunca uma sequência nem por conta própria.
- Leitura de tela ou área de transferência só por aperto manual de atalho (fases 2 e 3).
- Nada de ler memória ou arquivos do jogo. O único arquivo gravado na pasta dele é o filtro de itens, que é um formato oficial, e só depois do clique.
- O site de trade só é consultado num aperto do atalho (até 3 comparações por item, ou 6 buscas nos muito anunciados; até 4 gemas nas telas de escolha), respeitando os limites informados pela GGG. Ele não faz parte da API documentada; é o mesmo uso que Exiled Exchange 2 e Awakened PoE Trade fazem.
