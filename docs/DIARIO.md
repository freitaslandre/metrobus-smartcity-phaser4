# Diário de Desenvolvimento — MetroBus: Smart City

- **Unidade Curricular:** Sistemas Multimédia (2026–2027)
- **Curso:** Engenharia da Computação Gráfica e Multimédia (UNIPVC – ESTG)
- **Estudante:** André Freitas (N.º 33782)
- **Tema:** Cidades Inteligentes e Mobilidade Autónoma
- **Repositório Git:** https://github.com/freitaslandre/metrobus-smartcity-phaser4

---

## Sessão 1 — 17 de novembro de 2026

**Objetivo:** Conceção do jogo, definição dos requisitos técnicos do tema, elaboração dos protótipos de baixa fidelidade, criação do repositório Git e redação do Relatório Inicial.

**Atividades realizadas:**
- Analisei o enunciado do trabalho prático e alinhei a mecânica principal do jogo (MetroBus: Smart City) com o tema sorteado (Cidades Inteligentes e Mobilidade Autónoma).
- Defini os dois conceitos técnicos obrigatórios a implementar nas regras do jogo:
  1. **Infraestrutura Inteligente (V2I e Smart Grid):** semáforos adaptativos que dão prioridade ao transporte público mediante sensores de zona, e gestão dinâmica da bateria do autocarro elétrico com postos de carregamento.
  2. **Mobilidade Autónoma (Tráfego Conectado V2V e Roteamento Dinâmico):** veículos autónomos com manutenção automática de distância de segurança e recálculo de rotas alternativas em tempo real no minimapa perante bloqueios aleatórios na via.
- Estruturei a progressão em 2 níveis base (Cidade Calma e Muita Gente), prevendo um 3.º nível (Hora de Ponta) como extra, a mecânica de passageiros sob pedido (On-Demand) e a arquitetura modular em classes JavaScript (`Bus`, `TrafficCar`, `TrafficLight`, `Pedestrian`, `RoutePlanner`, `HUD`).
- Desenhei à mão os protótipos de baixa fidelidade (Menu Inicial e Ecrã de Jogo) e fotografei-os para inclusão no relatório.
- Criei o repositório remoto no GitHub (`metrobus-smartcity-phaser4`) e concluí a redação do Relatório Inicial para submissão até 18 de novembro.

**Problemas:**
- Dúvida inicial sobre como garantir que o jogo não fosse apenas visualmente temático, mas que integrasse mecânicas reais de cidades inteligentes sem comprometer a jogabilidade nem o prazo.
- Necessidade de ajustar a orientação e a legibilidade das fotografias dos esboços no documento final.

**Solução:**
- Integrei os sistemas V2I, V2V e Smart Grid diretamente nas condições de vitória/derrota e na pontuação (prioridade nos semáforos, necessidade estratégica de carregamento e desvio de bloqueios).
- Optei por utilizar o motor Arcade Physics em vez de Box2D, por ser mais simples para um jogo 2D top-down e facilitar a deteção de zonas/sensores.

**Decisões:**
- Fixar a arquitetura base antes da entrega do Relatório Inicial, uma vez que não são permitidas alterações ao jogo após 18 de novembro.
- Iniciar na próxima sessão a configuração base do projeto em Phaser 4, a estrutura de Scenes (`MainMenu`, `Game`, `GameOver`) e o mapa da cidade.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Google Gemini | Validação dos requisitos para a ideia. | Adaptei o conceito para condução de autocarro elétrico com câmara de seguimento e minimapa, desenhei os meus próprios protótipos à mão e ajustei o texto para refletir as funcionalidades que pretendo implementar. |
| Claude (Anthropic) | Revisão do Relatório Inicial face ao enunciado, correção de gralhas e do texto da secção do protótipo, e apoio na criação do repositório, do README e deste diário. | Aceitei as correções (regras de pontuação e vidas, conceitos 1 e 2 mais claros, Nível 3 como extra, indicação do VirtualJoystick). |

---

## Sessão 2 — 4 de dezembro de 2026 (manhã)

**Objetivo:** Configuração base do projeto em Phaser 4 e estrutura de Scenes (pré-carregamento, menu e jogo), com os efeitos sonoros.

**Atividades realizadas:**
- Clonei o repositório e criei a estrutura de pastas (`css/`, `js/`, `js/scenes/`, `lib/`, `assets/`, `tools/`).
- Adicionei o Phaser 4.2.1 como cópia local em `lib/phaser.min.js`, para o jogo funcionar sem ligação à internet e ficar sempre na mesma versão.
- Criei o `index.html` (carrega primeiro o Phaser e depois o código do jogo como módulo ES), o `css/style.css` (jogo a ocupar a janela, sem margens nem scroll) e o `js/phaser.js`, que liga o Phaser global aos módulos.
- Criei o `js/config.js` com todas as constantes do jogo (dimensões, grelha da cidade, autocarro, pontuação, bateria e parâmetros dos 3 níveis).
- Configurei o jogo no `main.js` com `Scale.FIT` (proporção 16:9 em qualquer ecrã) e Arcade Physics.
- Criei as cenas `PreloadScene` (barra de progresso com o nome do ficheiro a carregar), `MenuScene` (título animado com tween, botão JOGAR e tecla Enter) e `GameScene` (provisória, com ESC para voltar ao menu).
- Adicionei os efeitos sonoros e a música em `assets/audio/`, gerados por síntese com o script `tools/gen_audio.py` (sons originais, sem ficheiros externos).

**Problemas:**
- Ao abrir o jogo não aparecia nada: o `index.html` e o `style.css` tinham ficado vazios.
- No `main.js`, o import da cena de pré-carregamento estava escrito `preLoadScene.js`, mas o ficheiro chama-se `PreloadScene.js`.
- O VS Code mostrava centenas de avisos no `phaser.min.js`.

**Solução:**
- Preenchi o `index.html` e o `style.css`.
- Corrigi o nome no import. No Windows funcionaria na mesma, porque o sistema não distingue maiúsculas de minúsculas, mas num servidor Linux/Mac o jogo não arrancaria.
- Os avisos vêm do analisador do editor a ler a biblioteca minificada (todo o código numa só linha). O ficheiro é o oficial e não deve ser editado; fechar o separador faz os avisos desaparecerem.

**Decisões:**
- Construir o jogo de forma incremental, com um commit por funcionalidade, e testando o código antes de avançar.
- Gráficos: tudo o que se move (autocarro, carros, peões, semáforos, carregadores, barreiras) em spritesheets PNG ligadas ao código; o mapa em Tilemap com um tileset PNG, mas com a disposição gerada por código, para a cidade mudar em cada jogo (não é usado um mapa fixo feito no Tiled). Botões, HUD e minimapa desenhados por código.
- Comentários a explicar o que o código faz e porquê.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Claude (Anthropic) | Revisão do código-base do jogo a partir do Relatório Inicial, organizado em passos incrementais; geração dos sons por script; explicação do funcionamento de cada ficheiro e ajuda a resolver os erros. | Revi todo o código passo a passo, e testei cada parte antes de fazer commit, corrigi os erros encontrados (ficheiros vazios, nome do import) e decidi a abordagem gráfica (spritesheets PNG para os elementos móveis e mapa procedimental). |

---

## Sessão 3 — 4 de dezembro de 2026 (manhã)

**Objetivo:** Cidade procedimental, autocarro controlável e semáforos inteligentes (V2I).

**Atividades realizadas:**
- Criei a classe `CityMap`, que gera a cidade em duas partes:
  - um **grafo de ruas** (cruzamentos como nós e ruas como arestas), que vai servir para o tráfego e para o cálculo de rotas;
  - a **matriz de tiles**, onde o resto da divisão por 8 (2 tiles de estrada + 6 de quarteirão) decide se cada tile é estrada, passadeira, passeio ou interior. O tipo de cada quarteirão (edifícios, painéis solares, parque, praça) é sorteado com pesos.
- Criei o Tilemap a partir dessa matriz e do tileset `assets/images/tiles.png` (18 peças de 48×48) recorrendo à IA generativa. Os passeios e quarteirões ficam sólidos para as colisões.
- Usei um gerador aleatório com semente (`RandomDataGenerator`): a cidade muda em cada jogo, mas a mesma semente gera sempre a mesma cidade (aleatoriedade controlada).
- Criei a classe `Bus` com a spritesheet `bus.png` (4 frames: 2 de andar e 2 de travar) e as animações `bus-drive` e `bus-brake`. A condução usa um ângulo e uma velocidade decompostos em x e y com cos/sin, a viragem é proporcional à velocidade e a marcha-atrás é feita com a seta para baixo.
- Câmara a seguir o autocarro com suavização, limitada ao tamanho da cidade; colisão com os passeios (ressalto de frente, deslize de raspão).
- Tecla F para ecrã inteiro e meta tags para abrir o jogo em ecrã inteiro em telemóveis.
- Criei a classe `TrafficLight`, uma máquina de estados (verde → amarelo → todos vermelhos → verde no outro eixo), com a spritesheet `tlight.png` (vermelho, amarelo, verde) e cruzamentos com tempos desencontrados.
- Criei o `TrafficManager` com sensores de zona Arcade Physics em cada braço dos cruzamentos. Quando o autocarro se aproxima (pedido V2I), o semáforo encurta o verde do outro eixo ou prolonga o verde do autocarro, e aparece o ícone "V2I".
- Deteção de passagem no sinal vermelho: quando o autocarro entra num cruzamento, a posição anterior indica de que eixo vinha; se esse eixo estiver vermelho, conta uma infração e toca um apito.

**Problemas:**
- O jogo ficava com o ecrã escuro e a consola mostrava: `The requested module '../phaser.js' does not provide an export named 'default'`.
- Apareciam barras escuras dos lados do jogo.
- Os semáforos do eixo Este-Oeste estavam nos cantos errados: quem chegava de Oeste via, à sua direita, o semáforo do outro eixo.
- Os semáforos apareciam como quadrados pretos com uma diagonal verde.

**Solução:**
- O ficheiro `js/phaser.js` estava vazio. Acrescentei `export default window.Phaser;`, porque o `phaser.min.js` não é um módulo ES e só cria uma variável global.
- As barras são o comportamento normal do `Scale.FIT`, que mantém a proporção 16:9 sem deformar o jogo. Mantive o `FIT` e acrescentei o modo de ecrã inteiro, em vez de usar `ENVELOP` (cortaria partes do HUD) ou `RESIZE` (obrigaria a recalcular todas as posições da interface).
- Mudei a posição dos semáforos: em vez de 4 cantos fixos, cada semáforo é calculado a partir do sentido de quem chega, como numa estrada real (à direita e antes do cruzamento), com `posição = centro − d·58 + direita(d)·58`.
- O quadrado preto é o símbolo do Phaser para textura não encontrada: a spritesheet `tlight.png` não estava a ser carregada. Corrigi o ficheiro e a linha de carregamento no `PreloadScene`.

**Decisões:**
- O autocarro é desenhado virado para a direita e rodado por código (`setRotation`), porque se move em qualquer ângulo; os frames da spritesheet servem para a animação (andar/travar) e não para a direção.
- Corpo de física circular no autocarro: os retângulos do Arcade Physics não rodam com o sprite, e o círculo é igual em qualquer ângulo.
- Movimento multiplicado pelo tempo do frame (`dt`), para o autocarro andar à mesma velocidade a 30 ou a 60 FPS.
- Os carros autónomos vão circular sempre pela faixa da direita e respeitar o semáforo do seu sentido.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Claude (Anthropic) | Geração parcial e revisão do código da cidade procedimental, do autocarro, dos semáforos e dos sensores V2I; geração do tileset e das spritesheets do autocarro e dos semáforos; explicação da matemática usada (resto da divisão, cos/sin, vetor "direita"). | Testei cada funcionalidade antes de fazer commit; detetei que os semáforos não apareciam e pedi explicação, tratava-se do preload(); corrigi a posição dos semáforos para que ficasse mais intuitivo para o utilizador; escolhi manter `Scale.FIT` com ecrã inteiro. |

---

## Sessão 4 — 4 de dezembro de 2026 (tarde/noite)

**Objetivo:** Carros autónomos com comunicação V2V e peões a circular pela cidade.

**Atividades realizadas:**
- Criei a classe `TrafficCar`, com a spritesheet `cars.png` (5 cores, cada uma com os frames normal, travão, pisca esquerdo e pisca direito). Cada carro:
  - circula sempre pela faixa da direita, calculada com o vetor "direita" da direção (`(-d.y, d.x)`);
  - pára na linha de paragem quando o semáforo do seu sentido não está verde, travando suavemente para parar no sítio certo (`v² = 2·a·d`);
  - nos cruzamentos escolhe a rua seguinte ao acaso, com pesos (seguir em frente é mais provável do que virar), e faz as curvas por uma curva de Bézier quadrática.
- Implementei a comunicação V2V no `TrafficManager` (`findLeader`). Para cada carro, o produto escalar indica se outro veículo está à frente e o produto vetorial se está na mesma faixa. O carro ajusta a velocidade à distância livre e, se o veículo da frente anunciar que está a travar, trava mais cedo, o que evita colisões em cadeia.
- Os sensores de zona passaram também a contar os carros parados em fila em cada braço do cruzamento: o tempo de verde aumenta com a fila do eixo verde e diminui com a fila do outro eixo (densidade de tráfego).
- Colisões do autocarro com os carros: encostar devagar não conta; um toque dá aviso; acima de uma certa velocidade é uma colisão grave, com som e a câmara a tremer.
- Tecla TAB para mostrar os sensores: ligações V2V entre carros (verde a seguir, vermelho com o líder a travar), zonas V2I e filas.
- Criei a classe `Pedestrian`, com a spritesheet `ped.png` (4 variantes com 4 frames de passos), e um grafo de peões no `CityMap`: os vértices são as esquinas dos passeios e as ligações são troços de passeio ou passadeiras. Os peões passeiam de esquina em esquina e, quando o caminho passa por uma passadeira, só atravessam com o vermelho dos carros dessa rua (`canPedestriansCross`).
- Segurança dos peões em três níveis: o semáforo só os deixa atravessar com o vermelho dos carros; os carros param para peões à sua frente; o semáforo não dá prioridade V2I ao autocarro enquanto houver peões a atravessar a rua dele.
- Atropelar um peão termina o jogo (deteção com `overlap` e uma função de filtro: só conta se o peão estiver na estrada e o autocarro em andamento). Por agora o nível recomeça; o ecrã de Game Over será feito mais tarde.

**Problemas:**
- Os carros não tinham pisca de um lado só: o frame de "piscas" acendia as quatro luzes ao mesmo tempo, como os quatro piscas de emergência.
- Os peões ficavam sempre na mesma passadeira, a ir e voltar entre as duas pontas, o que não parecia natural.
- Dúvida sobre se os peões precisavam de sprites diferentes para andar para cima, para baixo e para os lados.

**Solução:**
- Com ajuda da IA generativa criei uma nova spritesheet dos carros com 4 frames por cor (normal, travão, pisca esquerdo, pisca direito). O lado da curva calcula-se com o produto vetorial entre a direção de entrada e a de saída (`d1.x·d2.y − d1.y·d2.x`): positivo é uma curva à direita, negativo à esquerda.
- Substituí as passadeiras fixas por um grafo de esquinas de passeio, para os peões poderem passear pela cidade e atravessar em qualquer passadeira.
- O jogo é visto de cima, por isso os peões são desenhados virados para a direita e rodados na direção em que andam; os frames da spritesheet são os passos e não a orientação. Usar frente/costas/lado (vista 3/4) misturaria perspetivas com o resto do jogo.

**Decisões:**
- Os carros só seguem veículos no mesmo sentido, para evitar impasses com carros a cruzar o cruzamento; um carro parado há demasiado tempo sem semáforo ignora o líder por um instante (desbloqueio de segurança).
- Corpo de física dos carros retangular, trocando largura e altura conforme a direção (horizontal ou vertical), porque os retângulos do Arcade Physics não rodam.
- O número de peões vem do `config.js`: 6 no nível 1, 28 no nível 2 e 32 no nível 3. Nos níveis 2 e 3 alguns peões são distraídos e atravessam fora de tempo, com um "!" por cima.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Claude (Anthropic) | Revisão e geração parcial do código dos carros autónomos (V2V), da densidade de fila nos semáforos e dos peões; geração das spritesheets dos carros e dos peões; explicação do produto escalar, do produto vetorial e da curva de Bézier usados. | Testei o tráfego e os peões antes de cada commit; detetei que os carros não tinham pisca de um lado só e que os peões ficavam presos na mesma passadeira, e pedi as correções; questionei a orientação dos sprites dos peões e optei por utilizar a rotação para as perspetivas. |

---

## Sessão 5 — 6 de dezembro de 2026 (manhã)

**Objetivo:** Paragens e passageiros, gestão de bateria (Smart Grid), cálculo de rotas (GPS) com minimapa e bloqueios de via aleatórios.

**Atividades realizadas:**
- **Paragens e passageiros:**
  - O `CityMap` passou a escolher ao acaso as ruas da Central de Transportes (perto do centro) e das paragens, afastadas umas das outras; o quarteirão da Central tem um edifício próprio.
  - Criei a classe `BusStop` (abrigo, zona marcada na estrada, passageiros à espera animados e anel no destino atual) e o `PassengerManager`.
  - A linha do nível é ordenada com a heurística do vizinho mais próximo a partir da Central e termina com o regresso à Central.
  - Para servir uma paragem, o autocarro tem de ficar quase parado dentro da zona durante 1 s: saem alguns passageiros (pontos) e entram os que estão à espera.
  - As entregas abaixo de um tempo de referência dão bónus. Surgem também pedidos on-demand noutras paragens, com prazo.
  - Pontuação com penalizações (sinal vermelho, toques e colisões com carros), pontos a flutuar no ecrã e passagem ao nível seguinte mantendo os pontos.
  - Seta à volta do autocarro a apontar para o destino.
- **Bateria (Smart Grid):**
  - O consumo depende da velocidade, da lotação e da dificuldade do nível.
  - Criei a classe `ChargingStation`, com a spritesheet `charger.png`: parado na zona SMART GRID, a bateria carrega, com partículas e som.
  - Abaixo de 20% aparece um aviso, abaixo de 12% o autocarro fica mais lento e a 0% o jogo termina.
  - A bateria que sobra no fim do nível soma-se ao bónus.
- **GPS e minimapa:**
  - Criei o `RoutePlanner`, que calcula o caminho mais curto com o algoritmo de Dijkstra. Parte do destino (as duas pontas da rua da paragem), calcula a distância de todos os cruzamentos até lá e depois segue o caminho a partir da rua onde está o autocarro.
  - A rota é recalculada várias vezes por segundo e desenhada na estrada.
  - O tempo de referência das entregas passou a usar o comprimento real da rota.
  - Minimapa com uma segunda câmara, com zoom para a cidade inteira caber num canto, mostrando a rota, as paragens, os pedidos on-demand, os carregadores, a Central e o autocarro.
- **Obras e acidentes:**
  - Criei as classes `RoadBlock` (barreiras animadas, cones, carro acidentado com fumo e zona de colisão) e `BlockageManager`.
  - A partir do nível 2, surgem ruas cortadas ao acaso, que reabrem passado algum tempo.
  - Uma rua bloqueada é ignorada pelo Dijkstra (a rota contorna-a e é recalculada logo) e pelos carros autónomos, e o autocarro bate nas barreiras.
  - Antes de cortar uma rua, uma pesquisa em profundidade (DFS) confirma que a cidade continua toda ligada.

**Problemas:**
- Ao recomeçar o nível (por exemplo, depois de atropelar um peão), o jogo parava com o erro `t.off is not a function`.
- Os passageiros a bordo apareciam como `undefined`/`NaN`, porque o autocarro não tinha essa propriedade.
- Dúvidas ao aplicar as alterações: se a linha `const rng = this.rng;` do `buildTiles()` devia ser removida, e como devia ficar o `levelComplete()` com o bónus da bateria.

**Solução:**
- O peão guardava o seu desvio pessoal numa propriedade chamada `off`. Como todos os objetos do Phaser têm um método `off()` para desligar eventos, a propriedade escondia o método e, ao destruir a cena, o Phaser tentava chamar um objeto como se fosse uma função. Mudei o nome da propriedade para `jitter`.
- Acrescentei `this.passengers = 0;` no construtor do `Bus`.
- A linha `const rng = this.rng;` tem de ficar, porque o bloco seguinte usa o `rng`. No `levelComplete()`, o bónus passou a ser `SCORE.levelBonus + Math.round(this.bus.battery)`.

**Decisões:**
- O nível 1 não tem bloqueios (rotas diretas), como previsto no relatório inicial; os bloqueios começam no nível 2.
- Os bloqueios nunca ficam em ruas com paragens, carregadores ou a Central, nem perto do autocarro, nem em cima de carros, e nunca dividem a cidade.
- Os marcadores do minimapa são desenhados no mundo, muito grandes, e a câmara principal ignora-os; o minimapa ignora a interface e os efeitos.
- O Dijkstra parte do destino em vez de partir do autocarro, porque assim o mesmo cálculo serve para qualquer posição do autocarro.

**Utilização de Inteligência Artificial:**

| Ferramenta | Finalidade | Resultado utilizado e decisões do estudante |
|---|---|---|
| Claude (Anthropic) | Geração parcial e revisão do código das paragens e passageiros, da bateria e carregadores, do cálculo de rotas com Dijkstra, do minimapa e dos bloqueios de via; geração das imagens e spritesheets (abrigo, seta, carregador, barreira, cone, carro acidentado, partículas); deteção, durante os testes, do erro da propriedade `off` e explicação da causa. | Testei cada funcionalidade antes de fazer commit; fiz um commit próprio para a correção do erro ao recomeçar o nível; esclareci dúvidas sobre o `rng` e o `levelComplete()` antes de alterar o código; mantive o nível 1 sem bloqueios, como previsto no relatório inicial. |