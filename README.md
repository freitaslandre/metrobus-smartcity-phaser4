# MetroBus: Smart City

Jogo 2D visto de cima, em HTML5 com **Phaser 4**, desenvolvido para a UC de
Sistemas Multimédia (2026/2027), Engenharia da Computação Gráfica e Multimédia, UNIPVC – ESTG.

- **Tema:** Cidades Inteligentes e Mobilidade Autónoma
- **Autor:** André Freitas (n.º 33782)
- **Repositório:** https://github.com/freitaslandre/metrobus-smartcity-phaser4
- **Jogar online:** https://freitaslandre.github.io/metrobus-smartcity-phaser4/ (GitHub Pages)

## Objetivo

O jogador conduz um autocarro elétrico numa cidade inteligente. Em cada nível tem de
cumprir a linha: passar por todas as paragens, por ordem, a deixar e a recolher passageiros,
e regressar ao terminal da Central de Transportes. Pelo caminho tem de respeitar os semáforos,
evitar carros e peões, gerir a bateria e contornar obras e acidentes.

A cidade é gerada por código e muda em cada jogo.

## Conceitos técnicos do tema

**1. Infraestrutura inteligente: V2I e Smart Grid**
- Semáforos inteligentes (`TrafficLight`), com máquina de estados verde → amarelo → todos vermelhos.
- Sensores de zona em cada rua que chega a um cruzamento (`TrafficManager`):
  - contam a fila de carros, e o verde dura mais no eixo com mais carros à espera;
  - detetam o autocarro, que pede prioridade (V2I), a andar ou parado. O semáforo corta o verde do
    outro eixo ou prolonga o verde do autocarro e mostra o ícone **V2I**.
- Os peões só atravessam com o vermelho dos carros. Enquanto o autocarro pede prioridade,
  nenhum peão novo começa a atravessar a rua dele.
- Bateria do autocarro elétrico. O consumo depende da velocidade, da lotação e do nível.
  Nas estações **SMART GRID** (`ChargingStation`) o autocarro carrega, parado.

**2. Mobilidade autónoma: V2V e roteamento dinâmico**
- Carros autónomos (`TrafficCar`):
  - circulam pela faixa da direita e param na linha de paragem;
  - fazem curvas suaves (Bézier) com o pisca do lado certo.
- Comunicação V2V (`findLeader`): cada carro conhece o veículo à sua frente na mesma faixa,
  mantém a distância de segurança e trava mais cedo quando o da frente anuncia que está a travar.
- GPS com o algoritmo de Dijkstra (`RoutePlanner`). A rota respeita o código da estrada: não há
  inversões de marcha e as paragens são abordadas pela faixa da direita. É recalculada várias vezes
  por segundo e logo que uma rua é cortada.
- Obras e acidentes aleatórios (`BlockageManager`). Uma pesquisa em profundidade (DFS) garante que
  um corte nunca divide a cidade.
- Minimapa com uma segunda câmara.

## Como executar

A forma mais simples é abrir a versão online (GitHub Pages), no computador ou no telemóvel:
https://freitaslandre.github.io/metrobus-smartcity-phaser4/

Para executar localmente:

O jogo usa módulos ES, por isso tem de ser aberto através de um servidor local
(abrir o `index.html` diretamente no browser não funciona).

**Opção 1: VS Code + Live Server (recomendado)**
1. Abrir a pasta do projeto no VS Code.
2. Clicar com o botão direito em `index.html` → **Open with Live Server**.

**Opção 2: linha de comandos** (na pasta do projeto)
```bash
npx serve .
# ou
python -m http.server 8000
```
Depois, abrir o endereço indicado (ex.: http://localhost:3000 ou http://localhost:8000).

Não é preciso instalar dependências: o Phaser está incluído em `lib/phaser.min.js`.

## Controlos

| Ação | Computador | Telemóvel / tablet |
|---|---|---|
| Acelerar / travar e marcha-atrás | ↑ / ↓ ou W / S | joystick virtual |
| Virar | ← / → ou A / D | joystick virtual |
| Buzina | Espaço | botão da buzina |
| Pausa / continuar | P ou ESC | botão ❚❚ |
| Reiniciar o nível | R | botão na pausa |
| Ecrã inteiro | F | botão ⛶ |
| Música ligada/desligada | M | (menu) |
| Mostrar sensores V2V/V2I | TAB | — |
| Começar a jogar (menu) | Enter | botão JOGAR |

A pausa tem três botões: **Continuar**, **Reiniciar nível** e **Menu**.

No telemóvel, o jogo deve ser jogado na horizontal. Na vertical aparece um aviso para rodar o
ecrã e o jogo fica em pausa.

**Limitação conhecida:** em telemóveis com menos capacidade gráfica, sobretudo no nível 3
(mais carros e peões), a fluidez baixa. No computador o jogo corre sem problemas.

## Regras e pontuação

Para servir uma paragem, o autocarro tem de ficar (quase) parado com alguma parte dentro do
**retângulo marcado** na faixa junto ao abrigo, até a barra encher. O anel à volta só indica
qual é a paragem de destino.

| Evento | Pontos |
|---|---|
| Passageiro que sai do autocarro | +10 |
| Entrega rápida, dentro do tempo de referência mostrado no HUD | +5 por passageiro |
| Pedido on-demand cumprido | +40 + segundos que sobraram |
| Nível concluído | +100 + % de bateria que sobrou |
| Passar um sinal vermelho | −50 |
| Toque num carro | −20 |
| Colisão grave com um carro | −60 |

- O jogador começa com **3 vidas**. Perde uma numa colisão grave e outra a cada **5 infrações**
  (sinais vermelhos) no mesmo nível.
- A cada **2 pedidos on-demand** cumpridos no mesmo nível ganha uma vida, até ao máximo de 3.
  Com as vidas no máximo, os pedidos dão só pontos.
- Na faixa mais exterior do anel da borda do mapa não há semáforos: quem lá circula tem sempre
  prioridade (sinal de estrada com prioridade).
- **Fim de jogo:** atropelar um peão, ficar sem bateria ou ficar sem vidas.
- A pontuação acumula de nível para nível. Os 5 melhores resultados ficam guardados no browser
  (`localStorage`), assim como as opções de som e os níveis desbloqueados.

## Níveis

| Nível | Nome | Paragens | Carros | Peões | Obras |
|---|---|---|---|---|---|
| 1 | Cidade Calma | 4 | 9 | 6 | não |
| 2 | Muita Gente | 6 | 16 | 28 (alguns distraídos) | até 4 |
| 3 | Hora de Ponta | 7 | 24 | 32 (mais distraídos) | até 5 |

Os níveis 2 e 3 começam **bloqueados** e são desbloqueados quando se completa o nível anterior.
O nível inicial escolhe-se no menu, no botão **Nível**.

## Estrutura do projeto

```
index.html              página do jogo (carrega o Phaser e depois js/main.js)
css/style.css           jogo a ocupar a janela inteira
lib/phaser.min.js       Phaser 4.2.1 (cópia local)
assets/images/          tileset da cidade e spritesheets (autocarro, carros, peões, semáforos...)
assets/audio/           efeitos sonoros e música (WAV)
tools/gen_audio.py      script que gerou os sons por síntese
docs/DIARIO.md          diário de desenvolvimento
js/
  main.js               configuração do Phaser (Scale.FIT 1280×720, Arcade Physics, cenas)
  phaser.js             liga o Phaser global aos módulos ES
  config.js             constantes do jogo e parâmetros dos 3 níveis
  scenes/               Preload, Menu, Instructions, Game, HUD (cena paralela), GameOver
  world/                CityMap (cidade procedimental e grafos), RoutePlanner (Dijkstra)
  entities/             Bus, TrafficCar, TrafficLight, Pedestrian, BusStop, ChargingStation, RoadBlock
  systems/              TrafficManager (V2I/V2V), PassengerManager, BlockageManager
  ui/                   UIButton, VirtualJoystick
  utils/                Storage (localStorage), Sfx (sons e música)
```

## Aspetos técnicos

- **Cenas:** pré-carregamento com barra de progresso, menu, instruções, jogo, HUD a correr
  em paralelo com o jogo, e ecrã de resultados.
- **Spritesheets e animações** em tudo o que se move: autocarro (andar/travar), carros
  (normal, travão e piscas, em 5 cores), peões (passos, 4 variantes), semáforos, carregadores
  (brilho) e barreiras (luz intermitente).
- **Tilemap** criado a partir de uma matriz gerada por código e de um tileset PNG, com esquinas
  arredondadas nos passeios. O gerador aleatório usa uma semente: a cidade muda em cada jogo,
  mas a mesma semente gera sempre a mesma cidade.
- **Arcade Physics:** colisões com os passeios, as esquinas arredondadas (corpos circulares),
  as barreiras e a borda do mapa (o autocarro desliza e endireita-se ao longo do obstáculo)
  e com os carros; sensores de zona; deteção de atropelamentos.
- **Câmaras:** a principal segue o autocarro, e uma segunda câmara faz o minimapa.
- **Partículas** (carregamento, faíscas das colisões, fumo dos acidentes), **tweens**
  (menu, pontos a flutuar, passageiros a embarcar e desembarcar) e **som** (efeitos e
  música, com opção para desligar).
- **Telemóvel:** `Scale.FIT`, ecrã inteiro, joystick virtual e aviso de orientação.

## Documentação

- Diário de desenvolvimento: [docs/DIARIO.md](docs/DIARIO.md)

## Créditos

- **Phaser 4.2.1:** https://phaser.io (licença MIT).
- **Imagens** (tileset e spritesheets): criadas para este projeto com apoio de IA (Claude, Anthropic)
  e exportadas em PNG.
- **Sons e música:** gerados por síntese com o script `tools/gen_audio.py`, criado para este projeto.
- A utilização de inteligência artificial em cada sessão está descrita no
  [diário de desenvolvimento](docs/DIARIO.md).
